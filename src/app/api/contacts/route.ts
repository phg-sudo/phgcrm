export const dynamic = 'force-dynamic'

// src/app/api/contacts/route.ts
import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/db/prisma'
import { scoreContact, guessTopicRelevance } from '@/lib/scoring/engine'
import { FOLDER_WARMTH_DEFAULTS } from '@/types'

async function getWarmthScores(): Promise<Record<string, number>> {
  try {
    const setting = await prisma.appSettings.findUnique({ where: { key: 'folderWarmthScores' } })
    return setting ? JSON.parse(setting.value) : FOLDER_WARMTH_DEFAULTS
  } catch { return FOLDER_WARMTH_DEFAULTS }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const folder = searchParams.get('folder')
    const search = searchParams.get('search')
    const status = searchParams.get('status')
    const limit = parseInt(searchParams.get('limit') || '100')
    const skip = parseInt(searchParams.get('skip') || '0')

    const where: Record<string, unknown> = {}
    if (folder) where.sourceFolder = folder
    if (status) where.status = status
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { company: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { lastNoteText: { contains: search, mode: 'insensitive' } },
        { industry: { contains: search, mode: 'insensitive' } },
      ]
    }

    const [contacts, total] = await Promise.all([
      prisma.contact.findMany({
        where,
        orderBy: { engagementScore: 'desc' },
        take: limit,
        skip,
        include: { notes: { orderBy: { noteDate: 'desc' }, take: 3 }, interactions: { orderBy: { occurredAt: 'desc' }, take: 5 } }
      }),
      prisma.contact.count({ where })
    ])

    const warmth = await getWarmthScores()
    const scored = contacts.map((c: any) => scoreContact(c as any, warmth))

    return NextResponse.json({ contacts: scored, total, skip, limit })
  } catch (e) {
    console.error('GET /api/contacts:', e)
    return NextResponse.json({ error: 'Failed to fetch contacts' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const warmth = await getWarmthScores()

    const topicScore = guessTopicRelevance(body)
    const scored = scoreContact({ ...body, topicRelevanceScore: topicScore }, warmth)

    const contact = await prisma.contact.create({
      data: {
        name: body.name,
        email: body.email || null,
        phone: body.phone || null,
        company: body.company || null,
        role: body.role || body.title || null,
        industry: body.industry || null,
        location: body.location || null,
        linkedinUrl: body.linkedinUrl || body.linkedin || null,
        sourceFolder: body.sourceFolder || 'Unknown',
        folderWarmthScore: warmth[body.sourceFolder] ?? 50,
        trustLevel: warmth[body.sourceFolder] ?? 50,
        lastContactDate: body.lastContactDate ? new Date(body.lastContactDate) : null,
        lastContactChannel: body.lastContactChannel || null,
        lastContactDirection: body.lastContactDirection || null,
        lastNoteText: body.lastNoteText || body.notes || null,
        estimatedNetWorth: body.estimatedNetWorth || null,
        businessOwner: body.businessOwner === true || body.businessOwner === 'true' || body.businessOwner === 'yes',
        investorStatus: body.investorStatus || null,
        taxComplexity: body.taxComplexity || null,
        topicRelevanceScore: topicScore,
        linkedinActivityScore: body.linkedinActivityScore ?? 35,
        responseRate: body.responseRate ?? 0.5,
        interactionCount: body.interactionCount ?? 0,
        meetingCount: body.meetingCount ?? 0,
        engagementScore: scored.engagementScore ?? 50,
        clientPotentialScore: scored.clientPotentialScore ?? 50,
        referralScore: scored.referralScore ?? 50,
        relationshipScore: scored.relationshipScore ?? 50,
        recommendedChannel: scored.recommendedChannel || null,
        recommendedAngle: scored.recommendedAngle || null,
        recommendedTiming: scored.recommendedTiming || null,
        status: body.status || 'active',
        lastScoredAt: new Date(),
      }
    })

    // Log scoring
    await prisma.scoringLog.create({
      data: {
        contactId: contact.id,
        engagementScore: contact.engagementScore,
        clientScore: contact.clientPotentialScore,
        referralScore: contact.referralScore,
        relationshipScore: contact.relationshipScore,
        triggeredBy: 'manual',
      }
    })

    // Add note if provided
    if (body.lastNoteText || body.notes) {
      await prisma.note.create({
        data: {
          contactId: contact.id,
          source: 'import',
          content: body.lastNoteText || body.notes,
          noteDate: new Date(),
        }
      })
    }

    return NextResponse.json(contact, { status: 201 })
  } catch (e) {
    console.error('POST /api/contacts:', e)
    return NextResponse.json({ error: 'Failed to create contact' }, { status: 500 })
  }
}
