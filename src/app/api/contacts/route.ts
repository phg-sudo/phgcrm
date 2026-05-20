export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function GET() {
  try {
    const { data, error } = await supabase
      .from('contacts')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) throw error
    return NextResponse.json({ contacts: data || [] })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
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
    if (error) throw error
    return NextResponse.json({ contact: data })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { ids } = await req.json()
    const { error } = await supabase.from('contacts').delete().in('id', ids)
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
