import { supabase } from './supabase'

// ── Name normalization ──────────────────────────────────────────────
// Strips punctuation, lowercases, removes common suffixes/prefixes
function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|dr|prof|jr|sr|ii|iii|iv)\b\.?/g, '')
    .replace(/[^a-z\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Extract just first + last name tokens for fuzzy matching
function nameTokens(name: string): string[] {
  return normalizeName(name).split(' ').filter(Boolean)
}

// Normalize phone — strip all non-digits
function normalizePhone(phone: string): string {
  return phone.replace(/\D/g, '').replace(/^1/, '') // remove country code
}

// Calculate similarity score between two normalized names
// Returns 0-1 where 1 = perfect match
function nameSimilarity(a: string, b: string): number {
  if (!a || !b) return 0

  const na = normalizeName(a)
  const nb = normalizeName(b)

  // Exact match
  if (na === nb) return 1.0

  const tokA = nameTokens(a)
  const tokB = nameTokens(b)

  if (!tokA.length || !tokB.length) return 0

  // First name + last name match (ignoring middle names)
  const firstA = tokA[0], lastA = tokA[tokA.length - 1]
  const firstB = tokB[0], lastB = tokB[tokB.length - 1]

  if (firstA === firstB && lastA === lastB) return 0.95

  // Last name match + first initial match
  if (lastA === lastB && firstA[0] === firstB[0]) return 0.85

  // All tokens of shorter name appear in longer name
  const shorter = tokA.length <= tokB.length ? tokA : tokB
  const longer = tokA.length <= tokB.length ? tokB : tokA
  const allMatch = shorter.every(t => longer.includes(t))
  if (allMatch && shorter.length >= 2) return 0.80

  // At least last name matches
  if (lastA === lastB) return 0.60

  return 0
}

// ── Main dedup function ─────────────────────────────────────────────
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

export async function smartUpsertContact(
  incoming: IncomingContact,
  source: string = 'sync'
): Promise<DedupeResult> {

  // Load all contacts for matching
  const { data: allContacts } = await supabase
    .from('contacts')
    .select('*')

  const contacts = allContacts || []

  // ── Step 1: Find best match ─────────────────────────────────────
  let matchedContact: any = null
  let matchReason = ''
  let bestScore = 0

  const incomingPhone = incoming.phone ? normalizePhone(incoming.phone) : ''
  const incomingEmail = incoming.email?.toLowerCase().trim() || ''

  for (const c of contacts) {
    // 1. Exact email match — highest confidence
    if (incomingEmail && c.email && c.email.toLowerCase() === incomingEmail) {
      matchedContact = c
      matchReason = 'email match'
      bestScore = 1.0
      break
    }

    // 2. Phone match
    if (incomingPhone && c.phone) {
      const existingPhone = normalizePhone(c.phone)
      if (incomingPhone.length >= 7 && existingPhone === incomingPhone) {
        if (1.0 > bestScore) {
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
        matchReason = `name match (${Math.round(score * 100)}% similarity)`
        bestScore = score
      }
    }
  }

  // ── Step 2a: No match — create new contact ──────────────────────
  if (!matchedContact) {
    if (!incoming.name) {
      return { action: 'skipped', contactId: '', matchReason: 'no name provided' }
    }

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

    if (error) throw new Error(`Failed to create contact: ${error.message}`)
    return { action: 'created', contactId: newContact.id }
  }

  // ── Step 2b: Match found — enrich with missing fields only ──────
  const updates: Record<string, any> = {}
  const fieldsAdded: string[] = []

  // Fields we can safely fill in if empty in CRM
  const enrichableFields: Array<{ key: string; incomingKey?: string; label: string }> = [
    { key: 'email',       label: 'Email' },
    { key: 'phone',       label: 'Phone' },
    { key: 'company',     label: 'Company' },
    { key: 'title',       label: 'Title' },
    { key: 'linkedin',    label: 'LinkedIn' },
    { key: 'facebook',    label: 'Facebook' },
    { key: 'source_folder', label: 'Source folder' },
  ]

  for (const field of enrichableFields) {
    const incomingVal = incoming[field.incomingKey || field.key]
    const existingVal = matchedContact[field.key]

    // Only fill if CRM field is empty and incoming has a value
    if (incomingVal && !existingVal) {
      updates[field.key] = incomingVal
      fieldsAdded.push(field.label)
    }
  }

  // Handle last_contact — only update if incoming date is more recent
  if (incoming.last_contact) {
    const existingDate = matchedContact.last_contact || ''
    if (incoming.last_contact > existingDate) {
      updates.last_contact = incoming.last_contact
      fieldsAdded.push('Last contact date')
    }
  }

  // Handle notes — APPEND to existing, don't overwrite
  if (incoming.notes && incoming.notes.trim()) {
    if (!matchedContact.notes) {
      updates.notes = incoming.notes
      fieldsAdded.push('Notes')
    } else if (!matchedContact.notes.includes(incoming.notes.trim().slice(0, 30))) {
      // Only append if this note content isn't already there
      updates.notes = matchedContact.notes + '\n\n— Synced from ' + source + ':\n' + incoming.notes
      fieldsAdded.push('Notes (appended)')
    }
  }

  // If nothing to update, skip
  if (Object.keys(updates).length === 0) {
    return {
      action: 'skipped',
      contactId: matchedContact.id,
      matchReason,
      fieldsAdded: []
    }
  }

  const { error: updateError } = await supabase
    .from('contacts')
    .update(updates)
    .eq('id', matchedContact.id)

  if (updateError) throw new Error(`Failed to enrich contact: ${updateError.message}`)

  return {
    action: 'enriched',
    contactId: matchedContact.id,
    fieldsAdded,
    matchReason
  }
}
