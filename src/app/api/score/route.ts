export const dynamic = 'force-dynamic'

// src/app/api/score/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db/prisma'
import { scoreContact } from '@/lib/scoring/engine'
import { FOLDER_WARMTH_DEFAULTS } from '@/types'

export async function POST(_req: NextRequest) {
  try {
    const setting = await prisma.appSettings.findUnique({ where: { key: 'folderWarmthScores' } })
    const warmth: Record<string, number> = setting ? JSON.parse(setting.value) : FOLDER_WARMTH_DEFAULTS

    const contacts = await prisma.contact.findMany()
    let updated = 0

    for (const contact of contacts) {
      const scored = scoreContact(contact as any, warmth)
      await prisma.contact.update({
        where: { id: contact.id },
        data: {
          engagementScore: scored.engagementScore,
          clientPotentialScore: scored.clientPotentialScore,
          referralScore: scored.referralScore,
          relationshipScore: scored.relationshipScore,
          recommendedChannel: scored.recommendedChannel,
          recommendedAngle: scored.recommendedAngle,
          recommendedTiming: scored.recommendedTiming,
          dataFreshness: scored.dataFreshness,
          lastScoredAt: new Date(),
        }
      })

      await prisma.scoringLog.create({
        data: {
          contactId: contact.id,
          engagementScore: scored.engagementScore ?? 50,
          clientScore: scored.clientPotentialScore ?? 50,
          referralScore: scored.referralScore ?? 50,
          relationshipScore: scored.relationshipScore ?? 50,
          triggeredBy: 'manual',
        }
      })
      updated++
    }

    return NextResponse.json({ ok: true, updated, timestamp: new Date().toISOString() })
  } catch (e) {
    console.error('POST /api/score:', e)
    return NextResponse.json({ error: 'Scoring failed' }, { status: 500 })
  }
}
