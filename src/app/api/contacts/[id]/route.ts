export const dynamic = 'force-dynamic'

// src/app/api/contacts/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db/prisma'
import { scoreContact } from '@/lib/scoring/engine'
import { FOLDER_WARMTH_DEFAULTS } from '@/types'

async function getWarmthScores() {
  try {
    const s = await prisma.appSettings.findUnique({ where: { key: 'folderWarmthScores' } })
    return s ? JSON.parse(s.value) : FOLDER_WARMTH_DEFAULTS
  } catch { return FOLDER_WARMTH_DEFAULTS }
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const contact = await prisma.contact.findUnique({
      where: { id },
      include: {
        notes: { orderBy: { noteDate: 'desc' } },
        interactions: { orderBy: { occurredAt: 'desc' } },
        scoringLogs: { orderBy: { scoredAt: 'desc' }, take: 10 },
      }
    })
    if (!contact) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const warmth = await getWarmthScores()
    return NextResponse.json(scoreContact(contact as any, warmth))
  } catch (e) {
    return NextResponse.json({ error: 'Failed to fetch contact' }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = await req.json()
    const warmth = await getWarmthScores()

    const updated = await prisma.contact.update({
      where: { id },
      data: {
        name: body.name,
        email: body.email ?? undefined,
        phone: body.phone ?? undefined,
        company: body.company ?? undefined,
        role: body.role ?? body.title ?? undefined,
        industry: body.industry ?? undefined,
        location: body.location ?? undefined,
        linkedinUrl: body.linkedinUrl ?? body.linkedin ?? undefined,
        sourceFolder: body.sourceFolder ?? undefined,
        folderWarmthScore: body.sourceFolder ? (warmth[body.sourceFolder] ?? 50) : undefined,
        lastContactDate: body.lastContactDate ? new Date(body.lastContactDate) : undefined,
        lastNoteText: body.lastNoteText ?? body.notes ?? undefined,
        estimatedNetWorth: body.estimatedNetWorth ?? undefined,
        businessOwner: body.businessOwner !== undefined
          ? (body.businessOwner === true || body.businessOwner === 'true' || body.businessOwner === 'yes')
          : undefined,
        investorStatus: body.investorStatus ?? undefined,
        taxComplexity: body.taxComplexity ?? undefined,
        status: body.status ?? undefined,
        updatedAt: new Date(),
      }
    })

    // Re-score
    const scored = scoreContact(updated as any, warmth)
    const rescored = await prisma.contact.update({
      where: { id },
      data: {
        engagementScore: scored.engagementScore,
        clientPotentialScore: scored.clientPotentialScore,
        referralScore: scored.referralScore,
        relationshipScore: scored.relationshipScore,
        recommendedChannel: scored.recommendedChannel,
        recommendedAngle: scored.recommendedAngle,
        recommendedTiming: scored.recommendedTiming,
        lastScoredAt: new Date(),
      }
    })

    return NextResponse.json(rescored)
  } catch (e) {
    return NextResponse.json({ error: 'Failed to update contact' }, { status: 500 })
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await prisma.contact.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: 'Failed to delete contact' }, { status: 500 })
  }
}

// PATCH — mark contacted today
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    const body = await req.json()
    const warmth = await getWarmthScores()
    const contact = await prisma.contact.findUnique({ where: { id } })
    if (!contact) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const today = new Date()
    const updated = await prisma.contact.update({
      where: { id },
      data: {
        lastContactDate: today,
        lastContactChannel: body.channel || 'manual',
        lastContactDirection: 'sent',
        interactionCount: { increment: 1 },
      }
    })

    // Log interaction
    await prisma.interaction.create({
      data: {
        contactId: id,
        channel: body.channel || 'manual',
        direction: 'sent',
        outcome: body.outcome || 'sent',
        summary: body.summary || 'Marked as contacted',
        occurredAt: today,
      }
    })

    const scored = scoreContact(updated as any, warmth)
    await prisma.contact.update({
      where: { id },
      data: {
        engagementScore: scored.engagementScore,
        relationshipScore: scored.relationshipScore,
        lastScoredAt: new Date(),
      }
    })

    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: 'Failed to mark contacted' }, { status: 500 })
  }
}
