export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

// Vercel cron calls this every hour
// Secured by CRON_SECRET env var
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const results: any[] = []

  try {
    // Get all users who have Google tokens stored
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

        // Pull contacts from Google
        const gcRes = await fetch(
          'https://people.googleapis.com/v1/people/me/connections?personFields=names,emailAddresses,phoneNumbers,organizations,urls,biographies&pageSize=1000',
          { headers: { 'Authorization': `Bearer ${tokens.access_token}` } }
        )
        const gcData = await gcRes.json()
        if (!gcRes.ok) throw new Error(gcData.error?.message || 'Google API error')

        const googleContacts = (gcData.connections || []).map((p: any) => ({
          name: p.names?.[0]?.displayName || '',
          email: p.emailAddresses?.[0]?.value || '',
          phone: p.phoneNumbers?.[0]?.value || '',
          company: p.organizations?.[0]?.name || '',
          title: p.organizations?.[0]?.title || '',
          linkedin: p.urls?.find((u: any) => u.value?.includes('linkedin'))?.value || '',
          notes: p.biographies?.[0]?.value || '',
          google_resource_name: p.resourceName,
        })).filter((c: any) => c.name)

        // Get existing contacts from DB
        const { data: existing } = await supabase.from('contacts').select('email, name, google_resource_name')

        const existingEmails = new Set((existing || []).map((c: any) => c.email?.toLowerCase()).filter(Boolean))
        const existingNames = new Set((existing || []).map((c: any) => c.name?.toLowerCase()).filter(Boolean))

        // Find new contacts not in CRM
        const newContacts = googleContacts.filter((gc: any) => {
          if (gc.email && existingEmails.has(gc.email.toLowerCase())) return false
          if (existingNames.has(gc.name.toLowerCase())) return false
          return true
        })

        if (newContacts.length > 0) {
          const rows = newContacts.map((c: any) => ({
            name: c.name,
            email: c.email || null,
            phone: c.phone || null,
            company: c.company || null,
            title: c.title || null,
            linkedin: c.linkedin || null,
            notes: c.notes || null,
            source_folder: 'Google Contacts',
            google_resource_name: c.google_resource_name || null,
          }))

          const { data: inserted, error } = await supabase.from('contacts').insert(rows).select()
          if (error) throw error

          results.push({
            user_id: row.user_id,
            added: inserted?.length || 0,
            total_google: googleContacts.length
          })

          // Log sync time
          await supabase.from('crm_settings').upsert({
            user_id: row.user_id,
            key: 'google_last_sync',
            value: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }, { onConflict: 'user_id,key' })
        } else {
          results.push({ user_id: row.user_id, added: 0, total_google: googleContacts.length })
        }
      } catch (userErr: any) {
        results.push({ user_id: row.user_id, error: userErr.message })
      }
    }

    return NextResponse.json({ ok: true, results, timestamp: new Date().toISOString() })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
