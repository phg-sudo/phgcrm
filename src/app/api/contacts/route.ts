export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await supabase.from('contacts').select('*').is('deleted_at', null).order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ contacts: data || [] })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json()
  const contact = {
    name: body.name,
    company: body.company || null,
    title: body.title || null,
    email: body.email || null,
    phone: body.phone || null,
    linkedin: body.linkedin || null,
    facebook: body.facebook || null,
    source_folder: body.sourceFolder || body.source_folder || null,
    last_contact: body.lastContactDate || body.last_contact || null,
    notes: body.lastNoteText || body.notes || null,
    estimated_net_worth: body.estimatedNetWorth || body.estimated_net_worth || null,
    business_owner: body.businessOwner !== undefined ? String(body.businessOwner) : null,
    investor_status: body.investorStatus || body.investor_status || null,
    tax_complexity: body.taxComplexity || body.tax_complexity || null,
    industry: body.industry || null,
    location: body.location || null,
    business_size: body.businessSize || body.business_size || null,
    accreditation_status: body.accreditationStatus || body.accreditation_status || null,
    lead_type: body.leadType || body.lead_type || null,
    lead_stage: body.leadStage || body.lead_stage || null,
  }
  const { data, error } = await supabase.from('contacts').insert(contact).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  // Auto-push to Google Contacts if connected
  autoPushToGoogle(data, session.id)
  // Track daily activity
  trackDailyActivity('contact_added')
  return NextResponse.json({ contact: data })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json()
  if (body.deleteAll) {
    const { error } = await supabase.from('contacts').delete().neq('id', '00000000-0000-0000-0000-000000000000')
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true, deleted: 'all' })
  }
  const { error } = await supabase.from('contacts').delete().in('id', body.ids)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// Auto-push new contact to Google Contacts if user has Google connected
async function autoPushToGoogle(contact: any, userId: string) {
  try {
    const { data: tokenRow } = await supabase
      .from('crm_settings')
      .select('value')
      .eq('user_id', userId)
      .eq('key', 'google_tokens')
      .single()

    if (!tokenRow) return

    const tokens: any = JSON.parse(tokenRow.value)
    let accessToken = tokens.access_token

    // Refresh if needed
    if (tokens.expiry_date && Date.now() > tokens.expiry_date - 60000) {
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
      if (refreshed.access_token) accessToken = refreshed.access_token
    }

    const gcRes = await fetch('https://people.googleapis.com/v1/people:createContact', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        names: [{ givenName: contact.name?.split(' ')[0], familyName: contact.name?.split(' ').slice(1).join(' ') }],
        emailAddresses: contact.email ? [{ value: contact.email }] : [],
        phoneNumbers: contact.phone ? [{ value: contact.phone }] : [],
        organizations: contact.company ? [{ name: contact.company, title: contact.title || '' }] : [],
      })
    })
    const gcData = await gcRes.json()
    if (gcData.resourceName) {
      await supabase.from('contacts').update({ google_resource_name: gcData.resourceName } as any).eq('id', contact.id)
    }
  } catch (e) {
    console.error('Auto Google push error:', e)
  }
}

async function trackDailyActivity(type: 'contact_added' | 'outreach_action') {
  try {
    const today = new Date().toISOString().slice(0, 10)
    const { data: existing } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()
    if (existing) {
      const update: any = {}
      if (type === 'contact_added') update.contacts_added = (existing.contacts_added || 0) + 1
      if (type === 'outreach_action') update.outreach_actions = (existing.outreach_actions || 0) + 1
      await supabase.from('daily_activity').update(update).eq('activity_date', today)
    } else {
      await supabase.from('daily_activity').insert({
        activity_date: today,
        contacts_added: type === 'contact_added' ? 1 : 0,
        outreach_actions: type === 'outreach_action' ? 1 : 0
      })
    }
  } catch (e) { console.error('Track activity error:', e) }
}
