// src/lib/scoring/engine.ts
// The 4 AI scoring models + channel recommender

import { Contact, ChannelRecommendation } from '@/types'

export function daysSince(dateStr: string | Date | null | undefined): number {
  if (!dateStr) return 999
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return 999
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000))
}

function clamp(v: number): number {
  return Math.min(100, Math.max(0, Math.round(v)))
}

// ── Score 1: Engagement Probability ───────────────────────────────
export function computeEngagementScore(
  contact: Partial<Contact>,
  warmthScores: Record<string, number>
): number {
  const days = daysSince(contact.lastContactDate)
  const recency = 100 * Math.exp(-0.02 * days)
  const warmth = warmthScores[contact.sourceFolder || ''] ?? 50
  const sentiment = (((contact.lastNoteSentiment ?? 0) + 1) / 2) * 100
  const topic = contact.topicRelevanceScore ?? 50
  const linkedin = contact.linkedinActivityScore ?? 30

  return clamp(
    recency   * 0.30 +
    warmth    * 0.25 +
    sentiment * 0.20 +
    topic     * 0.15 +
    linkedin  * 0.10
  )
}

// ── Score 2: Relationship Strength ────────────────────────────────
export function computeRelationshipScore(
  contact: Partial<Contact>,
  warmthScores: Record<string, number>
): number {
  const days = daysSince(contact.lastContactDate)
  const freq = Math.min((contact.interactionCount ?? 0) / 20, 1) * 100
  const recency = 100 * Math.exp(-0.015 * days)
  const responseRate = (contact.responseRate ?? 0.5) * 100
  const meetings = Math.min((contact.meetingCount ?? 0) / 5, 1) * 100
  const trust = contact.trustLevel ?? warmthScores[contact.sourceFolder || ''] ?? 50

  return clamp(
    recency      * 0.25 +
    freq         * 0.20 +
    responseRate * 0.20 +
    meetings     * 0.20 +
    trust        * 0.15
  )
}

// ── Score 3: Client Potential ─────────────────────────────────────
export function computeClientPotentialScore(contact: Partial<Contact>): number {
  const nwMap: Record<string, number> = {
    '<500k': 20, '500k-1m': 50, '1m-5m': 75, '5m+': 90, '10m+': 100
  }
  const nw = nwMap[contact.estimatedNetWorth ?? ''] ?? 40
  const investor = contact.investorStatus === 'active' ? 80
    : contact.investorStatus === 'passive' ? 50 : 20
  const tax = contact.taxComplexity === 'high' ? 100
    : contact.taxComplexity === 'medium' ? 60 : 20
  const biz = contact.businessOwner ? 80 : 30
  const topic = contact.topicRelevanceScore ?? 50

  return clamp(
    nw      * 0.30 +
    tax     * 0.25 +
    topic   * 0.20 +
    biz     * 0.15 +
    investor * 0.10
  )
}

// ── Score 4: Referral Probability ─────────────────────────────────
export function computeReferralScore(
  contact: Partial<Contact>,
  warmthScores: Record<string, number>
): number {
  const warmth = warmthScores[contact.sourceFolder ?? ''] ?? 50
  const depth = (contact.meetingCount ?? 0) > 2 ? 80
    : (contact.meetingCount ?? 0) > 0 ? 50 : 20
  const responseRate = (contact.responseRate ?? 0.3) * 100
  const linkedin = contact.linkedinActivityScore ?? 30

  return clamp(
    warmth       * 0.35 +
    depth        * 0.30 +
    responseRate * 0.20 +
    linkedin     * 0.15
  )
}

// ── Channel Recommender ───────────────────────────────────────────
export function recommendChannel(
  contact: Partial<Contact>,
  warmthScores: Record<string, number>
): ChannelRecommendation {
  const days = daysSince(contact.lastContactDate)
  const warmth = warmthScores[contact.sourceFolder ?? ''] ?? 50
  const topic = contact.topicRelevanceScore ?? 50
  const lastCh = contact.lastContactChannel
  const lastDir = contact.lastContactDirection

  if (warmth >= 75 && days <= 30)
    return { channel: 'text', angle: 'personal check-in', timing: 'this week' }

  if (lastCh === 'text' && lastDir === 'received')
    return { channel: 'text', angle: 'continue thread', timing: 'today' }

  if (warmth >= 60 && days <= 60)
    return {
      channel: 'email',
      angle: topic >= 70 ? 'tax strategy case study' : 'business growth insight',
      timing: 'this week'
    }

  if (topic >= 70 && days <= 90)
    return { channel: 'email', angle: 'tax strategy hook', timing: 'this week' }

  if ((contact.relationshipScore ?? 0) >= 70 && days <= 120)
    return { channel: 'email', angle: 'reconnect + podcast invite', timing: 'next 2 weeks' }

  if (days > 90 && days <= 150)
    return { channel: 'email', angle: 're-engagement — value first', timing: 'next 30 days' }

  if (days > 150 && warmth >= 50)
    return { channel: 'linkedin', angle: 'comment on their post first', timing: 'when they post' }

  return { channel: 'wait', angle: 'monitor for re-entry signal', timing: 'review in 30 days' }
}

// ── Topic Relevance Guesser ───────────────────────────────────────
export function guessTopicRelevance(contact: Partial<Contact>): number {
  const text = [
    contact.lastNoteText, contact.industry, contact.role, contact.company
  ].filter(Boolean).join(' ').toLowerCase()

  let score = 40
  if (/tax|cost seg|depreciation|1031|write.off|deduct/.test(text)) score += 30
  if (/real estate|multifamily|rental|property|apartment/.test(text)) score += 20
  if (/business|owner|ceo|founder|entrepreneur|partner/.test(text)) score += 15
  if (/invest|private equity|oil|gas|fund|alternative/.test(text)) score += 15
  return clamp(score)
}

// ── Decay Level ───────────────────────────────────────────────────
export function getDecayLevel(daysSinceContact: number): 'good' | 'amber' | 'warning' | 'danger' {
  if (daysSinceContact >= 90)  return 'danger'
  if (daysSinceContact >= 60)  return 'warning'
  if (daysSinceContact >= 30)  return 'amber'
  return 'good'
}

// ── Score everything ──────────────────────────────────────────────
export function scoreContact(
  contact: Partial<Contact>,
  warmthScores: Record<string, number>
): Partial<Contact> {
  const ds = daysSince(contact.lastContactDate)
  const topicScore = contact.topicRelevanceScore ?? guessTopicRelevance(contact)
  const enriched = { ...contact, topicRelevanceScore: topicScore, daysSince: ds }

  const engagementScore = computeEngagementScore(enriched, warmthScores)
  const relationshipScore = computeRelationshipScore(enriched, warmthScores)
  const clientPotentialScore = computeClientPotentialScore(enriched)
  const referralScore = computeReferralScore(enriched, warmthScores)
  const rec = recommendChannel({ ...enriched, relationshipScore }, warmthScores)

  return {
    ...enriched,
    engagementScore,
    relationshipScore,
    clientPotentialScore,
    referralScore,
    recommendedChannel: rec.channel,
    recommendedAngle: rec.angle,
    recommendedTiming: rec.timing,
    decayLevel: getDecayLevel(ds),
    dataFreshness: ds <= 1 ? 'green' : ds <= 7 ? 'amber' : 'red',
  }
}
