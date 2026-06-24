export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const contactId = searchParams.get('contact_id')
  if (!contactId) return NextResponse.json({ error: 'contact_id required' }, { status: 400 })
  const { data } = await supabase.from('contact_interactions').select('*').eq('contact_id', contactId).order('occurred_at', { ascending: false }).limit(50)
  return NextResponse.json({ interactions: data || [] })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { contact_id, type, summary, occurred_at } = await req.json()
  if (!contact_id || !type) return NextResponse.json({ error: 'contact_id and type required' }, { status: 400 })
  const { data, error } = await supabase.from('contact_interactions').insert({
    contact_id, type, summary: summary || null,
    occurred_at: occurred_at || new Date().toISOString()
  }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Update last_contact on the contact record
  await supabase.from('contacts').update({ last_contact: new Date().toISOString().slice(0, 10) }).eq('id', contact_id)

  // Track daily outreach activity (only for outreach types, not passive notes)
  if (['email', 'call', 'text', 'linkedin', 'meeting'].includes(type)) {
    const today = new Date().toISOString().slice(0, 10)
    const { data: existing } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()
    if (existing) {
      await supabase.from('daily_activity').update({ outreach_actions: (existing.outreach_actions || 0) + 1 }).eq('activity_date', today)
    } else {
      await supabase.from('daily_activity').insert({ activity_date: today, contacts_added: 0, outreach_actions: 1 })
    }
  }

  return NextResponse.json({ interaction: data })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await req.json()
  await supabase.from('contact_interactions').delete().eq('id', id)
  return NextResponse.json({ ok: true })
}
