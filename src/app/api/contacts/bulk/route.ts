export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function POST(req: NextRequest) {
  try {
    const { contacts } = await req.json()
    if (!contacts?.length) return NextResponse.json({ error: 'No contacts provided' }, { status: 400 })

    const rows = contacts.map((c: any) => ({
      name: c.name,
      company: c.company || null,
      title: c.title || null,
      email: c.email || null,
      phone: c.phone || null,
      linkedin: c.linkedin || null,
      source_folder: c.sourceFolder || c.source_folder || null,
      last_contact: c.lastContactDate || c.last_contact || null,
      notes: c.lastNoteText || c.notes || null,
      estimated_net_worth: c.estimatedNetWorth || c.estimated_net_worth || null,
      business_owner: c.businessOwner !== undefined ? String(c.businessOwner) : null,
      investor_status: c.investorStatus || c.investor_status || null,
      tax_complexity: c.taxComplexity || c.tax_complexity || null,
      industry: c.industry || null,
      location: c.location || null,
    }))

    const { data, error } = await supabase.from('contacts').insert(rows).select()
    if (error) throw error
    return NextResponse.json({ inserted: data?.length || 0, contacts: data })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
