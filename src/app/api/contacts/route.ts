export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data, error } = await supabase.from('contacts').select('*').order('created_at', { ascending: false })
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
    source_folder: body.sourceFolder || body.source_folder || null,
    last_contact: body.lastContactDate || body.last_contact || null,
    notes: body.lastNoteText || body.notes || null,
    estimated_net_worth: body.estimatedNetWorth || body.estimated_net_worth || null,
    business_owner: body.businessOwner !== undefined ? String(body.businessOwner) : null,
    investor_status: body.investorStatus || body.investor_status || null,
    tax_complexity: body.taxComplexity || body.tax_complexity || null,
    industry: body.industry || null,
    location: body.location || null,
  }
  const { data, error } = await supabase.from('contacts').insert(contact).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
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
