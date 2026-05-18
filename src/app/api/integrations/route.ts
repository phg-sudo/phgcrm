export const dynamic = 'force-dynamic'

// src/app/api/integrations/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db/prisma'

export async function GET() {
  try {
    const integrations = await prisma.integrationStatus.findMany({ orderBy: { name: 'asc' } })
    const settings = await prisma.appSettings.findMany()
    const settingsMap = Object.fromEntries(settings.map(s => [s.key, JSON.parse(s.value)]))
    return NextResponse.json({ integrations, settings: settingsMap })
  } catch (e) {
    return NextResponse.json({ error: 'Failed to fetch integrations' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    if (body.type === 'settings') {
      // Update app settings (warmth scores, etc.)
      for (const [key, value] of Object.entries(body.settings || {})) {
        await prisma.appSettings.upsert({
          where: { key },
          update: { value: JSON.stringify(value) },
          create: { key, value: JSON.stringify(value) },
        })
      }
      return NextResponse.json({ ok: true })
    }

    if (body.type === 'integration-status') {
      await prisma.integrationStatus.upsert({
        where: { name: body.name },
        update: { status: body.status, errorMsg: body.errorMsg, lastSyncAt: body.lastSyncAt ? new Date(body.lastSyncAt) : undefined },
        create: { name: body.name, status: body.status },
      })
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: 'Unknown type' }, { status: 400 })
  } catch (e) {
    return NextResponse.json({ error: 'Failed to update' }, { status: 500 })
  }
}
