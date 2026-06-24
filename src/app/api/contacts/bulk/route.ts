export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { contacts } = await req.json()
  if (!contacts?.length) return NextResponse.json({ error: 'No contacts provided' }, { status: 400 })
  const rows = contacts.map((c: any) => ({
    name: c.name,
    company: c.company || null,
    title: c.title || null,
    email: c.email || null,
    phone: c.phone || null,
    linkedin: c.linkedin || null,
    facebook: c.facebook || null,
    source_folder: c.sourceFolder || c.source_folder || null,
    last_contact: c.lastContactDate || c.last_contact || null,
    notes: c.lastNoteText || c.notes || null,
    estimated_net_worth: c.estimatedNetWorth || c.estimated_net_worth || null,
    business_owner: c.businessOwner !== undefined ? String(c.businessOwner) : null,
    investor_status: c.investorStatus || c.investor_status || null,
    tax_complexity: c.taxComplexity || c.tax_complexity || null,
    industry: c.industry || null,
    location: c.location || null,
    business_size: c.businessSize || c.business_size || null,
    accreditation_status: c.accreditationStatus || c.accreditation_status || null,
  }))
  const { data, error } = await supabase.from('contacts').insert(rows).select()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ inserted: data?.length || 0, contacts: data })
}
