import { supabase } from './supabase'

// ── Name normalization ──────────────────────────────────────────────
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|dr|prof|jr|sr|ii|iii|iv)\b\.?/g, '')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function nameTokens(name: string): string[] {
  return normalizeName(name).split(' ').filter(Boolean)
}

function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^1/, '')
}

function nameSimilarity(a: string, b: string): number {
  if (!a || !b) return 0
  const na = normalizeName(a)
  const nb = normalizeName(b)
  if (na === nb) return 1.0
  const tokA = nameTokens(a)
  const tokB = nameTokens(b)
  if (!tokA.length || !tokB.length) return 0
  const firstA = tokA[0], lastA = tokA[tokA.length - 1]
  const firstB = tokB[0], lastB = tokB[tokB.length - 1]
  if (firstA === firstB && lastA === lastB) return 0.95
  if (lastA === lastB && firstA[0] === firstB[0]) return 0.85
  const shorter = tokA.length <= tokB.length ? tokA : tokB
  const longer = tokA.length <= tokB.length ? tokB : tokA
  if (shorter.every(t => longer.includes(t)) && shorter.length >= 2) return 0.80
  if (lastA === lastB) return 0.60
  return 0
}

// ── Cache — load ALL contacts ONCE per sync session ─────────────────
// This is the key fix — we load contacts once, not on every insert
let contactCache: any[] | null = null
let cacheLoadedAt = 0

async function getContactCache(): Promise<any[]> {
  // Refresh cache if older than 5 minutes
  if (contactCache && Date.now() - cacheLoadedAt < 5 * 60 * 1000) {
    return contactCache
  }
  const { data } = await supabase
    .from('contacts')
    .select('id, name, email, phone, company, title, linkedin, facebook, notes, source_folder, last_contact')
  contactCache = data || []
  cacheLoadedAt = Date.now()
  return contactCache
}

export function clearContactCache() {
  contactCache = null
  cacheLoadedAt = 0
}

// ── Types ────────────────────────────────────────────────────────────
export interface IncomingContact {
  name?: string
  email?: string
  phone?: string
  company?: string
  title?: string
  notes?: string
  linkedin?: string
  facebook?: string
  source_folder?: string
  last_contact?: string
  [key: string]: any
}

export interface DedupeResult {
  action: 'created' | 'enriched' | 'skipped'
  contactId: string
  fieldsAdded?: string[]
  matchReason?: string
}

// ── Main smart upsert ────────────────────────────────────────────────
export async function smartUpsertContact(
  incoming: IncomingContact,
  source: string = 'sync'
): Promise<DedupeResult> {

  if (!incoming.name?.trim()) {
    return { action: 'skipped', contactId: '', matchReason: 'no name' }
  }

  // Use cached contacts — much faster than loading on every call
  const contacts = await getContactCache()

  const incomingEmail = incoming.email?.toLowerCase().trim() || ''
  const incomingPhone = incoming.phone ? normalizePhone(incoming.phone) : ''

  let matchedContact: any = null
  let matchReason = ''
  let bestScore = 0

  for (const c of contacts) {
    // 1. Exact email match
    if (incomingEmail && c.email && c.email.toLowerCase().trim() === incomingEmail) {
      matchedContact = c
      matchReason = 'email match'
      bestScore = 1.0
      break
    }

    // 2. Phone match
    if (incomingPhone.length >= 7 && c.phone) {
      if (normalizePhone(c.phone) === incomingPhone) {
        if (0.95 > bestScore) {
          matchedContact = c
          matchReason = 'phone match'
          bestScore = 0.95
        }
      }
    }

    // 3. Fuzzy name match
    if (incoming.name && c.name) {
      const score = nameSimilarity(incoming.name, c.name)
      if (score >= 0.80 && score > bestScore) {
        matchedContact = c
        matchReason = `name match (${Math.round(score * 100)}%)`
        bestScore = score
      }
    }
  }

  // ── No match → create new ────────────────────────────────────────
  if (!matchedContact) {
    const { data: newContact, error } = await supabase
      .from('contacts')
      .insert({
        name: incoming.name,
        email: incoming.email || null,
        phone: incoming.phone || null,
        company: incoming.company || null,
        title: incoming.title || null,
        linkedin: incoming.linkedin || null,
        facebook: incoming.facebook || null,
        notes: incoming.notes || null,
        source_folder: incoming.source_folder || source,
        last_contact: incoming.last_contact || null,
      })
      .select()
      .single()

    if (error) throw new Error(`Create failed: ${error.message}`)

    // Add to cache so subsequent inserts in same batch know about this one
    contactCache?.push(newContact)

    return { action: 'created', contactId: newContact.id }
  }

  // ── Match found → enrich missing fields only ──────────────────────
  const updates: Record<string, any> = {}
  const fieldsAdded: string[] = []

  const enrichable = [
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
    { key: 'company', label: 'Company' },
    { key: 'title', label: 'Title' },
    { key: 'linkedin', label: 'LinkedIn' },
    { key: 'facebook', label: 'Facebook' },
    { key: 'source_folder', label: 'Source folder' },
  ]

  for (const field of enrichable) {
    const inVal = incoming[field.key]
    const exVal = matchedContact[field.key]
    if (inVal && !exVal) {
      updates[field.key] = inVal
      fieldsAdded.push(field.label)
    }
  }

  // Last contact — only update if more recent
  if (incoming.last_contact) {
    const existing = matchedContact.last_contact || ''
    if (incoming.last_contact > existing) {
      updates.last_contact = incoming.last_contact
      fieldsAdded.push('Last contact')
    }
  }

  // Notes — append only if new content
  if (incoming.notes?.trim()) {
    if (!matchedContact.notes) {
      updates.notes = incoming.notes
      fieldsAdded.push('Notes')
    } else if (!matchedContact.notes.includes(incoming.notes.trim().slice(0, 30))) {
      updates.notes = matchedContact.notes + '\n\n— ' + source + ':\n' + incoming.notes
      fieldsAdded.push('Notes (appended)')
    }
  }

  if (Object.keys(updates).length === 0) {
    return { action: 'skipped', contactId: matchedContact.id, matchReason, fieldsAdded: [] }
  }

  const { error } = await supabase
    .from('contacts')
    .update(updates)
    .eq('id', matchedContact.id)

  if (error) throw new Error(`Enrich failed: ${error.message}`)

  // Update cache entry
  if (contactCache) {
    const idx = contactCache.findIndex(c => c.id === matchedContact.id)
    if (idx > -1) Object.assign(contactCache[idx], updates)
  }

  return { action: 'enriched', contactId: matchedContact.id, fieldsAdded, matchReason }
}
