export const dynamic = 'force-dynamic'

// src/app/api/drafts/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db/prisma'
import { generateDraftMessage } from '@/lib/ai/drafts'
import { FOLDER_WARMTH_DEFAULTS } from '@/types'

export async function POST(req: NextRequest) {
  try {
    const { contactId, channel } = await req.json()
    if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

    const contact = await prisma.contact.findUnique({ where: { id: contactId } })
    if (!contact) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })

    const setting = await prisma.appSettings.findUnique({ where: { key: 'folderWarmthScores' } })
    const warmth: Record<string, number> = setting ? JSON.parse(setting.value) : FOLDER_WARMTH_DEFAULTS
    const warmthScore = warmth[contact.sourceFolder] ?? 50

    const { draft, needsReview } = await generateDraftMessage(contact as any, channel || contact.recommendedChannel || 'email', warmthScore)

    // Save draft to contact
    await prisma.contact.update({
      where: { id: contactId },
      data: {
        draftMessage: draft,
        draftMessageChannel: channel || contact.recommendedChannel || 'email',
        draftGeneratedAt: new Date(),
        draftNeedsReview: needsReview,
      }
    })

    return NextResponse.json({ draft, needsReview, channel: channel || contact.recommendedChannel })
  } catch (e: any) {
    console.error('POST /api/drafts:', e)
    if (e?.status === 401) return NextResponse.json({ error: 'Invalid Anthropic API key' }, { status: 401 })
    return NextResponse.json({ error: e.message || 'Failed to generate draft' }, { status: 500 })
  }
}
