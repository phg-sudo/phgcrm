export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { smartUpsertContact } from '@/lib/dedup'
import { isBearerAuthorized } from '@/lib/mcp-access'
import { syncCalendarContacts } from '../../calendar-sync/route'

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (!isBearerAuthorized(authHeader, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const results: any[] = []

  try {
    const { data: tokenRows } = await supabase
      .from('crm_settings')
      .select('user_id, value')
      .eq('key', 'google_tokens')

    if (!tokenRows?.length) {
      return NextResponse.json({ message: 'No users with Google connected', synced: 0 })
    }

    for (const row of tokenRows) {
      try {
        let tokens: any = JSON.parse(row.value)

        // Refresh token if expired
        if (tokens.expiry_date && Date.now() > tokens.expiry_date - 60000) {
          const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
              client_id: process.env.GOOGLE_CLIENT_ID || '',
              client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
              refresh_token: tokens.refresh_token,
              grant_type: 'refresh_token',
            })
          })
          const refreshed = await refreshRes.json()
          if (refreshed.access_token) {
            tokens.access_token = refreshed.access_token
            tokens.expiry_date = Date.now() + (refreshed.expires_in * 1000)
            await supabase.from('crm_settings').upsert({
              user_id: row.user_id,
              key: 'google_tokens',
              value: JSON.stringify(tokens),
              updated_at: new Date().toISOString()
            }, { onConflict: 'user_id,key' })
          }
        }

        // ── Google Contacts sync ──────────────────────────────────
        const gcRes = await fetch(
          'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations,urls,biographies&pageSize=1000',
          { headers: { 'Authorization': `Bearer ${tokens.access_token}` } }
        )
        const gcData = await gcRes.json()
        if (!gcRes.ok) throw new Error(gcData.error?.message || 'Google API error')

        let gcAdded = 0, gcEnriched = 0, gcSkipped = 0

        for (const p of (gcData.connections || [])) {
          const name = p.names?.[0]?.displayName || ''
          if (!name) continue

          const result = await smartUpsertContact({
            name,
            email: p.emailAddresses?.[0]?.value || undefined,
            phone: p.phoneNumbers?.[0]?.value || undefined,
            company: p.organizations?.[0]?.name || undefined,
            title: p.organizations?.[0]?.title || undefined,
            linkedin: p.urls?.find((u: any) => u.value?.includes('linkedin'))?.value || undefined,
            notes: p.biographies?.[0]?.value || undefined,
            source_folder: 'Google Contacts',
          }, 'Google Contacts')

          if (result.action === 'created') gcAdded++
          else if (result.action === 'enriched') gcEnriched++
          else gcSkipped++
        }

        results.push({
          user_id: row.user_id,
          source: 'google_contacts',
          added: gcAdded,
          enriched: gcEnriched,
          skipped: gcSkipped
        })

        // Save Google Contacts sync time
        await supabase.from('crm_settings').upsert({
          user_id: row.user_id,
          key: 'google_last_sync',
          value: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,key' })

        // ── Calendar sync ─────────────────────────────────────────
        const calResult = await syncCalendarContacts(row.user_id)
        results.push({
          user_id: row.user_id,
          source: 'calendar',
          added: calResult.added,
          enriched: calResult.enriched,
          skipped: calResult.skipped,
          errors: calResult.errors
        })

      } catch (userErr: any) {
        results.push({ user_id: row.user_id, error: userErr.message })
      }
    }

    return NextResponse.json({ ok: true, results, timestamp: new Date().toISOString() })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
