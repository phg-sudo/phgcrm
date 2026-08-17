export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { smartUpsertContact } from '@/lib/dedup'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { contacts } = await req.json()
  if (!contacts?.length) return NextResponse.json({ error: 'No contacts provided' }, { status: 400 })

  let created = 0, enriched = 0, skipped = 0
  const errors: string[] = []

  for (const c of contacts) {
    if (!c.name) { skipped++; continue }
    try {
      const result = await smartUpsertContact({
        name: c.name,
        email: c.email || undefined,
        phone: c.phone || undefined,
        company: c.company || undefined,
        title: c.title || undefined,
        linkedin: c.linkedin || undefined,
        facebook: c.facebook || undefined,
        notes: c.lastNoteText || c.notes || undefined,
        source_folder: c.sourceFolder || c.source_folder || undefined,
        last_contact: c.lastContactDate || c.last_contact || undefined,
        estimated_net_worth: c.estimatedNetWorth || c.estimated_net_worth || undefined,
        business_owner: c.businessOwner !== undefined ? String(c.businessOwner) : undefined,
        investor_status: c.investorStatus || c.investor_status || undefined,
        tax_complexity: c.taxComplexity || c.tax_complexity || undefined,
        industry: c.industry || undefined,
        location: c.location || undefined,
        business_size: c.businessSize || c.business_size || undefined,
        accreditation_status: c.accreditationStatus || c.accreditation_status || undefined,
        lead_type: c.leadType || c.lead_type || undefined,
        lead_stage: c.leadStage || c.lead_stage || undefined,
      }, 'CSV Import')

      if (result.action === 'created') created++
      else if (result.action === 'enriched') enriched++
      else skipped++
    } catch(e: any) {
      errors.push(`${c.name}: ${e.message}`)
      skipped++
    }
  }

  return NextResponse.json({ inserted: created, enriched, skipped, errors })
}
