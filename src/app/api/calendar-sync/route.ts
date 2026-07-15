export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'
import { smartUpsertContact } from '@/lib/dedup'

// Cleans meeting description — removes links, zoom/meet junk, keeps only human-written notes
function cleanDescription(raw: string): string {
  if (!raw) return ''
  const lines = raw.split('\n').map(l => l.trim()).filter(Boolean)
  const junkPatterns = [
    /https?:\/\//i,
    /zoom\.us/i,
    /meet\.google\.com/i,
    /teams\.microsoft\.com/i,
    /webex\.com/i,
    /whereby\.com/i,
    /join.*meeting/i,
    /meeting.*id[:\s]/i,
    /passcode[:\s]/i,
    /dial.*in/i,
    /^\+\d[\d\s\-().]+$/,
    /^[\d]{3}[\s\-][\d]{3}[\s\-][\d]{4}/,
    /^meeting link/i,
    /^join zoom/i,
    /^google meet/i,
    /^microsoft teams/i,
    /^video call/i,
    /^conference call/i,
    /^call details/i,
    /^-{3,}/,
    /^_{3,}/,
    /^={3,}/,
    /^\*{3,}/,
    /calendar\.google\.com/i,
    /mailto:/i,
    /you.*invited/i,
    /accept.*decline/i,
    /view.*calendar/i,
    /unsubscribe/i,
    /^when:/i,
    /^where:/i,
    /^organizer:/i,
    /^guests:/i,
  ]
  const cleanLines = lines.filter(line => !junkPatterns.some(p => p.test(line)))
  const result = cleanLines.join('\n').trim()
  return result.length < 10 ? '' : result
}

async function getAccessToken(userId: string): Promise<string | null> {
  const { data: tokenRow } = await supabase
    .from('crm_settings').select('value').eq('user_id', userId).eq('key', 'google_tokens').single()
  if (!tokenRow) return null
  let tokens: any
  try { tokens = JSON.parse(tokenRow.value) } catch { return null }
  if (tokens.expiry_date && Date.now() > tokens.expiry_date - 60000) {
    try {
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: process.env.GOOGLE_CLIENT_ID || '',
          client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
          refresh_token: tokens.refresh_token,
          grant_type: 'refresh_token',
        })
      })
      const refreshed = await r.json()
      if (refreshed.access_token) {
        tokens.access_token = refreshed.access_token
        tokens.expiry_date = Date.now() + (refreshed.expires_in * 1000)
        await supabase.from('crm_settings').upsert({
          user_id: userId, key: 'google_tokens',
          value: JSON.stringify(tokens), updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,key' })
      }
    } catch(e) {}
  }
  return tokens.access_token || null
}

export async function syncCalendarContacts(userId: string): Promise<{ added: number; enriched: number; skipped: number; errors: string[] }> {
  const result = { added: 0, enriched: 0, skipped: 0, errors: [] as string[] }

  const accessToken = await getAccessToken(userId)
  if (!accessToken) {
    result.errors.push('No Google token — user needs to reconnect Gmail/Calendar')
    return result
  }

  // Get Paul's email to exclude self
  const { data: userRow } = await supabase.from('crm_users').select('email').eq('id', userId).single()
  const paulEmail = userRow?.email?.toLowerCase() || ''

  // Pull last 60 days of calendar events
  const timeMin = new Date(Date.now() - 60 * 86400000).toISOString()
  const timeMax = new Date().toISOString()

  const calRes = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=250&singleEvents=true&orderBy=startTime`,
    { headers: { 'Authorization': `Bearer ${accessToken}` } }
  )
  const calData = await calRes.json()
  if (!calRes.ok) {
    result.errors.push(`Calendar API error: ${calData.error?.message || 'Unknown'}`)
    return result
  }

  const events = calData.items || []

  for (const event of events) {
    if (event.status === 'cancelled') continue

    const attendees: any[] = event.attendees || []
    const description = cleanDescription(event.description || '')
    const eventTitle = event.summary || 'Meeting'
    const eventDate = (event.start?.dateTime || event.start?.date || '').slice(0, 10)

    for (const attendee of attendees) {
      const email = attendee.email?.toLowerCase()
      if (!email) continue
      if (email === paulEmail) continue
      if (email.includes('resource.calendar.google.com')) continue
      if (attendee.resource) continue

      // Build name from displayName or derive from email
      let name = attendee.displayName || ''
      if (!name && email) {
        name = email.split('@')[0]
          .replace(/[._\-]/g, ' ')
          .replace(/\b\w/g, (c: string) => c.toUpperCase())
          .trim()
      }
      if (!name) continue

      try {
        const dedupeResult = await smartUpsertContact({
          name,
          email: attendee.email || undefined,
          notes: description || undefined,
          source_folder: 'Google Calendar',
          last_contact: eventDate || undefined,
        }, 'Google Calendar')

        if (dedupeResult.action === 'created') {
          result.added++
          // Log first interaction
          await supabase.from('contact_interactions').insert({
            contact_id: dedupeResult.contactId,
            type: 'meeting',
            summary: description ? `${eventTitle} — ${description.slice(0, 200)}` : eventTitle,
            occurred_at: event.start?.dateTime || eventDate + 'T09:00:00Z'
          })
        } else if (dedupeResult.action === 'enriched') {
          result.enriched++
          // Log what was enriched
          const enrichNote = `Auto-enriched from Google Calendar (${eventTitle}): added ${dedupeResult.fieldsAdded?.join(', ')}`
          await supabase.from('contact_interactions').insert({
            contact_id: dedupeResult.contactId,
            type: 'meeting',
            summary: description ? `${eventTitle} — ${description.slice(0, 200)}` : eventTitle,
            occurred_at: event.start?.dateTime || eventDate + 'T09:00:00Z'
          })
        } else {
          result.skipped++
        }
      } catch(e: any) {
        result.errors.push(`${name}: ${e.message}`)
      }
    }
  }

  // Save last sync time
  await supabase.from('crm_settings').upsert({
    user_id: userId,
    key: 'calendar_last_sync',
    value: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }, { onConflict: 'user_id,key' })

  return result
}

// Manual trigger
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const result = await syncCalendarContacts(session.id)
    return NextResponse.json({ ok: true, ...result })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
