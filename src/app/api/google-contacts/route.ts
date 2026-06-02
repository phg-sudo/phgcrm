export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Get stored Google tokens
  const { data: tokenRow } = await supabase
    .from('crm_settings')
    .select('value')
    .eq('user_id', session.id)
    .eq('key', 'google_tokens')
    .single()

  if (!tokenRow) return NextResponse.json({ error: 'Gmail not connected. Connect Gmail in Settings first.' }, { status: 401 })

  let tokens: any
  try { tokens = JSON.parse(tokenRow.value) } catch { return NextResponse.json({ error: 'Invalid token data' }, { status: 500 }) }

  // Refresh token if needed
  let accessToken = tokens.access_token
  if (tokens.expiry_date && Date.now() > tokens.expiry_date - 60000) {
    try {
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
        accessToken = refreshed.access_token
        tokens.access_token = accessToken
        tokens.expiry_date = Date.now() + (refreshed.expires_in * 1000)
        await supabase.from('crm_settings').upsert({ user_id: session.id, key: 'google_tokens', value: JSON.stringify(tokens) }, { onConflict: 'user_id,key' })
      }
    } catch(e) { console.error('Token refresh error:', e) }
  }

  const body = await req.json()
  const { action, contact } = body

  if (action === 'push') {
    // Push a single contact to Google Contacts
    try {
      const gcPerson: any = {
        names: [{ givenName: contact.name?.split(' ')[0] || contact.name, familyName: contact.name?.split(' ').slice(1).join(' ') || '' }],
        organizations: contact.company ? [{ name: contact.company, title: contact.title || '' }] : [],
        emailAddresses: contact.email ? [{ value: contact.email }] : [],
        phoneNumbers: contact.phone ? [{ value: contact.phone }] : [],
        urls: contact.linkedin ? [{ value: contact.linkedin, type: 'LinkedIn' }] : [],
        biographies: contact.notes ? [{ value: contact.notes, contentType: 'TEXT_PLAIN' }] : [],
      }

      const res = await fetch('https://people.googleapis.com/v1/people:createContact', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(gcPerson)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error?.message || 'Google Contacts API error')

      // Save the Google resource name so we can update it later
      const resourceName = data.resourceName
      await supabase.from('contacts').update({ google_resource_name: resourceName } as any).eq('id', contact.id)

      return NextResponse.json({ ok: true, resourceName })
    } catch(e: any) { return NextResponse.json({ error: e.message }, { status: 500 }) }
  }

  if (action === 'pull') {
    // Pull contacts from Google and return them for import
    try {
      const res = await fetch('https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations,urls,biographies&pageSize=1000', {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error?.message || 'Google Contacts API error')

      const mapped = (data.connections || []).map((p: any) => ({
        name: p.names?.[0]?.displayName || '',
        email: p.emailAddresses?.[0]?.value || '',
        phone: p.phoneNumbers?.[0]?.value || '',
        company: p.organizations?.[0]?.name || '',
        title: p.organizations?.[0]?.title || '',
        linkedin: p.urls?.find((u: any) => u.value?.includes('linkedin'))?.value || '',
        notes: p.biographies?.[0]?.value || '',
        google_resource_name: p.resourceName,
      })).filter((c: any) => c.name)

      return NextResponse.json({ contacts: mapped, total: mapped.length })
    } catch(e: any) { return NextResponse.json({ error: e.message }, { status: 500 }) }
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
}
