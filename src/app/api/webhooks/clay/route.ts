export const dynamic = 'force-dynamic'

// src/app/api/webhooks/clay/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db/prisma'
import { scoreContact, guessTopicRelevance } from '@/lib/scoring/engine'
import { FOLDER_WARMTH_DEFAULTS } from '@/types'

export async function POST(req: NextRequest) {
  try {
    // Verify webhook secret
    const secret = req.headers.get('x-clay-webhook-secret')
    if (process.env.CLAY_WEBHOOK_SECRET && secret !== process.env.CLAY_WEBHOOK_SECRET) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const payload = await req.json()

    // Log the webhook
    await prisma.webhookLog.create({
      data: { source: 'clay', payload: JSON.stringify(payload), processed: false }
    })

    const warmthSetting = await prisma.appSettings.findUnique({ where: { key: 'folderWarmthScores' } })
    const warmth = warmthSetting ? JSON.parse(warmthSetting.value) : FOLDER_WARMTH_DEFAULTS

    // Clay sends contacts as an array or single object
    const contacts = Array.isArray(payload) ? payload : [payload]

    let processed = 0
    for (const raw of contacts) {
      try {
        const email = raw.email || raw.Email || null
        const existing = email
          ? await prisma.contact.findUnique({ where: { email } })
          : null

        const contactData = {
          name: raw.name || raw.Name || raw.full_name || 'Unknown',
          email,
          phone: raw.phone || raw.Phone || null,
          company: raw.company || raw.Company || raw.organization || null,
          role: raw.title || raw.Title || raw.role || null,
          industry: raw.industry || raw.Industry || null,
          location: raw.location || raw.Location || raw.city || null,
          linkedinUrl: raw.linkedin_url || raw.linkedin || raw.LinkedIn || null,
          sourceFolder: raw.source_folder || raw.source || 'Clay',
          estimatedNetWorth: raw.estimated_net_worth || raw.net_worth || null,
          linkedinActivityScore: raw.linkedin_activity_score ?? 40,
          topicRelevanceScore: raw.topic_relevance ?? null,
        }

        if (!contactData.topicRelevanceScore) {
          contactData.topicRelevanceScore = guessTopicRelevance(contactData)
        }

        const scored = scoreContact({
          ...contactData,
          folderWarmthScore: warmth[contactData.sourceFolder] ?? 50,
        }, warmth)

        if (existing) {
          await prisma.contact.update({
            where: { id: existing.id },
            data: {
              ...contactData,
              folderWarmthScore: warmth[contactData.sourceFolder] ?? 50,
              engagementScore: scored.engagementScore,
              clientPotentialScore: scored.clientPotentialScore,
              referralScore: scored.referralScore,
              relationshipScore: scored.relationshipScore,
              recommendedChannel: scored.recommendedChannel,
              recommendedAngle: scored.recommendedAngle,
              recommendedTiming: scored.recommendedTiming,
              lastSyncedAt: new Date(),
              lastScoredAt: new Date(),
            }
          })
        } else {
          await prisma.contact.create({
            data: {
              ...contactData,
              folderWarmthScore: warmth[contactData.sourceFolder] ?? 50,
              trustLevel: warmth[contactData.sourceFolder] ?? 50,
              engagementScore: scored.engagementScore ?? 50,
              clientPotentialScore: scored.clientPotentialScore ?? 50,
              referralScore: scored.referralScore ?? 50,
              relationshipScore: scored.relationshipScore ?? 50,
              recommendedChannel: scored.recommendedChannel,
              recommendedAngle: scored.recommendedAngle,
              recommendedTiming: scored.recommendedTiming,
              lastSyncedAt: new Date(),
              lastScoredAt: new Date(),
              status: 'active',
            }
          })
        }
        processed++
      } catch (err) {
        console.error('Clay webhook contact error:', err)
      }
    }

    // Mark webhook as processed
    await prisma.webhookLog.updateMany({
      where: { source: 'clay', processed: false },
      data: { processed: true, processedAt: new Date() }
    })

    await prisma.integrationStatus.upsert({
      where: { name: 'clay' },
      update: { status: 'connected', lastSyncAt: new Date() },
      create: { name: 'clay', status: 'connected', lastSyncAt: new Date() }
    })

    return NextResponse.json({ ok: true, processed })
  } catch (e) {
    console.error('Clay webhook error:', e)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}
