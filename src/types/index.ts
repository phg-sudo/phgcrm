// src/types/index.ts

export interface Contact {
  id: string
  createdAt: string
  updatedAt: string
  name: string
  email?: string | null
  phone?: string | null
  company?: string | null
  role?: string | null
  industry?: string | null
  location?: string | null
  linkedinUrl?: string | null
  twitterHandle?: string | null
  avatarUrl?: string | null
  sourceFolder: string
  folderWarmthScore: number
  relationshipStage: 'cold' | 'warm' | 'active' | 'client' | 'partner'
  trustLevel: number
  preferredChannel?: string | null
  communicationStyle?: string | null
  lastContactDate?: string | null
  lastContactChannel?: string | null
  lastContactDirection?: string | null
  interactionCount: number
  responseRate?: number | null
  avgResponseDays?: number | null
  meetingCount: number
  lastNoteText?: string | null
  lastNoteSentiment?: number | null
  lastNoteDate?: string | null
  personalNotes?: string | null
  estimatedNetWorth?: string | null
  realEstateOwner: boolean
  businessOwner: boolean
  investorStatus?: string | null
  taxComplexity?: string | null
  engagementScore: number
  clientPotentialScore: number
  referralScore: number
  relationshipScore: number
  topicRelevanceScore: number
  linkedinActivityScore: number
  recommendedChannel?: string | null
  recommendedTiming?: string | null
  recommendedAngle?: string | null
  draftMessage?: string | null
  draftMessageChannel?: string | null
  draftNeedsReview: boolean
  status: string
  estimatedLTV?: number | null
  closeProbability?: number | null
  dataFreshness?: string | null
  daysSince?: number
  decayLevel?: 'good' | 'amber' | 'warning' | 'danger'
  notes?: Note[]
  interactions?: Interaction[]
}

export interface Note {
  id: string
  contactId: string
  source: string
  content: string
  sentiment?: number | null
  topics?: string | null
  createdAt: string
  noteDate: string
}

export interface Interaction {
  id: string
  contactId: string
  channel: string
  direction: string
  outcome?: string | null
  summary?: string | null
  occurredAt: string
  createdAt: string
}

export interface IntegrationStatus {
  id: string
  name: string
  status: 'connected' | 'error' | 'disconnected' | 'syncing'
  lastSyncAt?: string | null
  errorMsg?: string | null
  updatedAt: string
}

export interface ChannelRecommendation {
  channel: 'text' | 'email' | 'call' | 'linkedin' | 'wait'
  angle: string
  timing: string
}

export type SortKey = keyof Contact
export type DecayLevel = 'good' | 'amber' | 'warning' | 'danger'
export type ContactStatus = 'active' | 'cold' | 'warm' | 'booked' | 'client' | 'archived'

export const FOLDER_WARMTH_DEFAULTS: Record<string, number> = {
  'GoBundance': 90,
  'Referral': 85,
  'Existing Client': 95,
  'Mastermind': 70,
  'Podcast Guest': 75,
  'Gentle Networking': 65,
  'APEX Event': 60,
  'Real Estate Community': 65,
  'Investor Event': 55,
  'Conference': 45,
  'LinkedIn Cold': 30,
  'Twitter/X': 25,
}

export const SOURCE_FOLDERS = Object.keys(FOLDER_WARMTH_DEFAULTS)

export const FOLDER_COLORS: Record<string, { bg: string; fg: string }> = {
  'GoBundance':            { bg: 'rgba(201,168,76,0.12)',  fg: '#C9A84C' },
  'Referral':              { bg: 'rgba(76,168,112,0.12)',  fg: '#4CA870' },
  'Existing Client':       { bg: 'rgba(76,168,112,0.16)',  fg: '#4CA870' },
  'Podcast Guest':         { bg: 'rgba(139,114,216,0.12)', fg: '#8B72D8' },
  'Mastermind':            { bg: 'rgba(201,168,76,0.12)',  fg: '#C9A84C' },
  'Gentle Networking':     { bg: 'rgba(74,143,216,0.12)',  fg: '#4A8FD8' },
  'APEX Event':            { bg: 'rgba(212,146,58,0.12)',  fg: '#D4923A' },
  'Real Estate Community': { bg: 'rgba(76,168,112,0.12)',  fg: '#4CA870' },
  'Investor Event':        { bg: 'rgba(212,146,58,0.10)',  fg: '#D4923A' },
  'Conference':            { bg: 'rgba(74,143,216,0.10)',  fg: '#4A8FD8' },
  'LinkedIn Cold':         { bg: 'rgba(74,143,216,0.08)',  fg: '#4A8FD8' },
  'Twitter/X':             { bg: 'rgba(139,143,168,0.10)', fg: '#9A9486' },
}
