// prisma/seed.ts
// Run: npm run db:seed

import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding PHG Relationship Intelligence database...')

  // Clear existing data
  await prisma.scoringLog.deleteMany()
  await prisma.interaction.deleteMany()
  await prisma.note.deleteMany()
  await prisma.outreachLog.deleteMany()
  await prisma.contactTag.deleteMany()
  await prisma.contact.deleteMany()
  await prisma.tag.deleteMany()
  await prisma.appSettings.deleteMany()

  // Default app settings — folder warmth scores
  const warmthSettings = {
    'GoBundance': 90, 'Referral': 85, 'Existing Client': 95,
    'Mastermind': 70, 'Podcast Guest': 75, 'Gentle Networking': 65,
    'APEX Event': 60, 'Real Estate Community': 65, 'Investor Event': 55,
    'Conference': 45, 'LinkedIn Cold': 30, 'Twitter/X': 25
  }

  await prisma.appSettings.create({
    data: { key: 'folderWarmthScores', value: JSON.stringify(warmthSettings) }
  })

  await prisma.appSettings.create({
    data: { key: 'decayThresholds', value: JSON.stringify({ amber: 30, warning: 60, danger: 90, cold: 150 }) }
  })

  // Seed tags
  const tags = await Promise.all([
    prisma.tag.create({ data: { name: 'High Priority', color: '#C9A84C' } }),
    prisma.tag.create({ data: { name: 'Tax Strategy', color: '#4CA870' } }),
    prisma.tag.create({ data: { name: 'Real Estate', color: '#4A8FD8' } }),
    prisma.tag.create({ data: { name: 'Podcast Guest', color: '#8B72D8' } }),
    prisma.tag.create({ data: { name: 'Referral Source', color: '#D4923A' } }),
  ])

  // Seed integration status records
  const integrations = ['gmail', 'onenote', 'calendar', 'clay', 'ghl', 'linkedin']
  for (const name of integrations) {
    await prisma.integrationStatus.upsert({
      where: { name },
      update: {},
      create: { name, status: 'disconnected' }
    })
  }

  // Demo contacts
  const contacts = [
    {
      name: 'Marcus Webb', email: 'marcus@webbcap.com', phone: '512-555-0101',
      company: 'Webb Capital Group', role: 'Managing Partner',
      industry: 'Real Estate', location: 'Dallas TX',
      sourceFolder: 'GoBundance', folderWarmthScore: 90,
      trustLevel: 85, relationshipStage: 'warm',
      lastContactDate: new Date('2026-03-20'), lastContactChannel: 'call', lastContactDirection: 'sent',
      interactionCount: 8, meetingCount: 3, responseRate: 0.8,
      lastNoteText: 'Discussed cost segregation for his TX apartment complex. Very interested. Wants intro call with my tax team. Has 6 properties total.',
      lastNoteSentiment: 0.8, estimatedNetWorth: '5m+', businessOwner: true,
      investorStatus: 'active', taxComplexity: 'high', realEstateOwner: true,
      engagementScore: 78, clientPotentialScore: 88, referralScore: 82, relationshipScore: 76,
      topicRelevanceScore: 90, linkedinActivityScore: 70,
      recommendedChannel: 'text', recommendedAngle: 'personal check-in',
      recommendedTiming: 'this week', status: 'warm'
    },
    {
      name: 'Jennifer Okafor', email: 'jennifer@okaformed.com',
      company: 'Okafor Medical Group', role: 'CEO & Physician',
      industry: 'Healthcare', location: 'Austin TX',
      sourceFolder: 'Referral', folderWarmthScore: 85,
      trustLevel: 80, relationshipStage: 'warm',
      lastContactDate: new Date('2026-04-10'), lastContactChannel: 'email', lastContactDirection: 'received',
      interactionCount: 3, meetingCount: 1, responseRate: 0.7,
      lastNoteText: 'Referred by Marcus. High earner, no current tax strategy. Was surprised by depreciation opportunities. Has 4 practices.',
      lastNoteSentiment: 0.7, estimatedNetWorth: '1m-5m', businessOwner: true,
      investorStatus: 'passive', taxComplexity: 'high',
      engagementScore: 72, clientPotentialScore: 82, referralScore: 70, relationshipScore: 65,
      topicRelevanceScore: 80, linkedinActivityScore: 45,
      recommendedChannel: 'email', recommendedAngle: 'tax strategy case study',
      recommendedTiming: 'this week', status: 'warm'
    },
    {
      name: 'Chris Yamamoto', email: 'chris@yamamoto.com',
      company: 'Yamamoto Construction', role: 'Founder & CEO',
      industry: 'Construction', location: 'Phoenix AZ',
      sourceFolder: 'Podcast Guest', folderWarmthScore: 75,
      trustLevel: 70, relationshipStage: 'warm',
      lastContactDate: new Date('2026-01-15'), lastContactChannel: 'email', lastContactDirection: 'sent',
      interactionCount: 2, meetingCount: 1, responseRate: 0.5,
      lastNoteText: 'Great episode on scaling trades businesses. Mentioned he holds 4 commercial properties and pays a ton in taxes. Said his CPA is "useless."',
      lastNoteSentiment: 0.6, estimatedNetWorth: '1m-5m', businessOwner: true,
      investorStatus: 'passive', taxComplexity: 'medium', realEstateOwner: true,
      engagementScore: 55, clientPotentialScore: 72, referralScore: 60, relationshipScore: 52,
      topicRelevanceScore: 75, linkedinActivityScore: 40,
      recommendedChannel: 'email', recommendedAngle: 'tax strategy hook',
      recommendedTiming: 'this week', status: 'active'
    },
    {
      name: 'Sarah Mitchell', email: 'sarah@mitchelllaw.com',
      company: 'Mitchell Law Group', role: 'Managing Attorney',
      industry: 'Legal', location: 'Denver CO',
      sourceFolder: 'GoBundance', folderWarmthScore: 90,
      trustLevel: 90, relationshipStage: 'active',
      lastContactDate: new Date('2025-12-01'), lastContactChannel: 'meeting', lastContactDirection: 'sent',
      interactionCount: 12, meetingCount: 4, responseRate: 0.6,
      lastNoteText: 'Attended mastermind in Cabo. Said she has 3 partners all earning $800k+ looking for tax solutions. Wants to do a group call.',
      lastNoteSentiment: 0.75, estimatedNetWorth: '1m-5m', businessOwner: true,
      investorStatus: 'passive', taxComplexity: 'high',
      engagementScore: 48, clientPotentialScore: 85, referralScore: 88, relationshipScore: 78,
      topicRelevanceScore: 82, linkedinActivityScore: 55,
      recommendedChannel: 'email', recommendedAngle: 'reconnect + podcast invite',
      recommendedTiming: 'next 2 weeks', status: 'active'
    },
    {
      name: 'David Torres', email: 'david@torresdso.com',
      company: 'Torres Dental DSO', role: 'CEO',
      industry: 'Healthcare', location: 'San Diego CA',
      sourceFolder: 'APEX Event', folderWarmthScore: 60,
      trustLevel: 60, relationshipStage: 'cold',
      lastContactDate: new Date('2026-02-28'), lastContactChannel: 'email', lastContactDirection: 'sent',
      interactionCount: 2, meetingCount: 1, responseRate: 0.4,
      lastNoteText: 'Met at APEX. Owns 12 dental practices, $8M revenue. Very interested in cost seg and oil & gas write-offs. Following up.',
      lastNoteSentiment: 0.5, estimatedNetWorth: '5m+', businessOwner: true,
      investorStatus: 'active', taxComplexity: 'high',
      engagementScore: 62, clientPotentialScore: 90, referralScore: 58, relationshipScore: 48,
      topicRelevanceScore: 88, linkedinActivityScore: 35,
      recommendedChannel: 'email', recommendedAngle: 'tax strategy case study',
      recommendedTiming: 'this week', status: 'active'
    },
    {
      name: 'Priya Nair', email: 'priya@nairfamily.com',
      company: 'Nair Family Office', role: 'Principal',
      industry: 'Finance', location: 'New York NY',
      sourceFolder: 'Investor Event', folderWarmthScore: 55,
      trustLevel: 55, relationshipStage: 'cold',
      lastContactDate: new Date('2025-10-05'), lastContactChannel: 'linkedin', lastContactDirection: 'sent',
      interactionCount: 1, meetingCount: 0, responseRate: 0.3,
      lastNoteText: 'Family office with $40M AUM. Looking for alternatives to stocks. Not yet warm enough for direct conversation but extremely high potential.',
      lastNoteSentiment: 0.3, estimatedNetWorth: '5m+', businessOwner: false,
      investorStatus: 'active', taxComplexity: 'high',
      engagementScore: 35, clientPotentialScore: 92, referralScore: 52, relationshipScore: 32,
      topicRelevanceScore: 70, linkedinActivityScore: 60,
      recommendedChannel: 'email', recommendedAngle: 're-engagement — value first',
      recommendedTiming: 'next 30 days', status: 'cold'
    },
    {
      name: 'Michelle DeSouza', email: 'mdesouza@desouzavc.com',
      company: 'DeSouza Ventures', role: 'Managing Director',
      industry: 'Venture Capital', location: 'Miami FL',
      sourceFolder: 'Mastermind', folderWarmthScore: 70,
      trustLevel: 95, relationshipStage: 'active',
      lastContactDate: new Date('2026-04-01'), lastContactChannel: 'call', lastContactDirection: 'received',
      interactionCount: 20, meetingCount: 6, responseRate: 0.85,
      lastNoteText: 'Long-time mastermind member. Refers 2-3 people per year. Said she would intro me to her LPs if I could do a group session.',
      lastNoteSentiment: 0.9, estimatedNetWorth: '5m+', businessOwner: false,
      investorStatus: 'active', taxComplexity: 'high',
      engagementScore: 74, clientPotentialScore: 80, referralScore: 91, relationshipScore: 88,
      topicRelevanceScore: 78, linkedinActivityScore: 75,
      recommendedChannel: 'text', recommendedAngle: 'personal check-in',
      recommendedTiming: 'this week', status: 'warm'
    },
    {
      name: 'Angela Kim', email: 'angela@kimproperties.com',
      company: 'Kim Properties', role: 'Real Estate Developer',
      industry: 'Real Estate', location: 'Atlanta GA',
      sourceFolder: 'Real Estate Community', folderWarmthScore: 65,
      trustLevel: 65, relationshipStage: 'cold',
      lastContactDate: new Date('2025-11-20'), lastContactChannel: 'email', lastContactDirection: 'sent',
      interactionCount: 1, meetingCount: 0, responseRate: 0.5,
      lastNoteText: 'Develops multifamily in Southeast. Said her CPA "doesn\'t know what cost seg is." This is a direct in. Very warm conversation at event.',
      lastNoteSentiment: 0.6, estimatedNetWorth: '5m+', businessOwner: true,
      investorStatus: 'active', taxComplexity: 'high', realEstateOwner: true,
      engagementScore: 38, clientPotentialScore: 88, referralScore: 60, relationshipScore: 35,
      topicRelevanceScore: 92, linkedinActivityScore: 40,
      recommendedChannel: 'email', recommendedAngle: 're-engagement — value first',
      recommendedTiming: 'next 30 days', status: 'cold'
    },
  ]

  for (const contact of contacts) {
    const created = await prisma.contact.create({ data: contact })

    // Add interactions
    if (contact.interactionCount > 0) {
      await prisma.interaction.create({
        data: {
          contactId: created.id,
          channel: contact.lastContactChannel || 'email',
          direction: contact.lastContactDirection || 'sent',
          outcome: 'replied',
          summary: `Last touchpoint via ${contact.lastContactChannel}`,
          occurredAt: contact.lastContactDate || new Date(),
        }
      })
    }

    // Add note
    if (contact.lastNoteText) {
      await prisma.note.create({
        data: {
          contactId: created.id,
          source: 'manual',
          content: contact.lastNoteText,
          sentiment: contact.lastNoteSentiment,
          topics: JSON.stringify(['tax strategy', 'real estate']),
          noteDate: contact.lastContactDate || new Date(),
        }
      })
    }

    // Add scoring log
    await prisma.scoringLog.create({
      data: {
        contactId: created.id,
        engagementScore: contact.engagementScore,
        clientScore: contact.clientPotentialScore,
        referralScore: contact.referralScore,
        relationshipScore: contact.relationshipScore,
        triggeredBy: 'seed',
      }
    })
  }

  console.log(`✅ Seeded ${contacts.length} contacts with notes, interactions, and scoring logs`)
  console.log('✅ Seeded integration status records')
  console.log('✅ Seeded default app settings')
  console.log('✅ Seeded tags')
  console.log('\n🚀 Run: npm run dev')
}

main()
  .catch(e => { console.error('Seed error:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
