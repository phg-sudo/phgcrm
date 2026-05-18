export const dynamic = 'force-dynamic'

// src/app/api/webhooks/ghl/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db/prisma'

export async function POST(req: NextRequest) {
  try {
    const secret = req.headers.get('x-ghl-webhook-secret')
    if (process.env.GHL_WEBHOOK_SECRET && secret !== process.env.GHL_WEBHOOK_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const payload = await req.json()
    await prisma.webhookLog.create({
      data: { source: 'ghl', payload: JSON.stringify(payload), processed: false }
    })

    // GHL sends contact data when someone books a call
    const email = payload.email || payload.Email || payload.contact?.email
    const name = payload.name || payload.Name || payload.contact?.name || payload.firstName

    if (email) {
      const contact = await prisma.contact.findUnique({ where: { email } })
      if (contact) {
        await prisma.contact.update({
          where: { id: contact.id },
          data: {
            status: 'booked',
            lastContactDate: new Date(),
            lastContactChannel: 'calendar',
            lastSyncedAt: new Date(),
          }
        })
        await prisma.interaction.create({
          data: {
            contactId: contact.id,
            channel: 'calendar',
            direction: 'received',
            outcome: 'booked',
            summary: `Booked call via GoHighLevel. ${payload.calendar_name || ''}`.trim(),
            occurredAt: new Date(),
          }
        })
      }
    }

    await prisma.webhookLog.updateMany({
      where: { source: 'ghl', processed: false },
      data: { processed: true, processedAt: new Date() }
    })

    await prisma.integrationStatus.upsert({
      where: { name: 'ghl' },
      update: { status: 'connected', lastSyncAt: new Date() },
      create: { name: 'ghl', status: 'connected', lastSyncAt: new Date() }
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('GHL webhook error:', e)
    return NextResponse.json({ error: 'Webhook failed' }, { status: 500 })
  }
}
