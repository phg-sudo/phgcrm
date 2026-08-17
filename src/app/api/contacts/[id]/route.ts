export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })

  try {
    const body = await req.json()

    // Build update object — only include fields that were sent
    const update: Record<string, any> = {}
    const fieldMap: Record<string, string> = {
      name: 'name',
      company: 'company',
      title: 'title',
      email: 'email',
      phone: 'phone',
      linkedin: 'linkedin',
      facebook: 'facebook',
      source_folder: 'source_folder',
      last_contact: 'last_contact',
      notes: 'notes',
      estimated_net_worth: 'estimated_net_worth',
      business_owner: 'business_owner',
      investor_status: 'investor_status',
      tax_complexity: 'tax_complexity',
      industry: 'industry',
      location: 'location',
      business_size: 'business_size',
      accreditation_status: 'accreditation_status',
      deleted_at: 'deleted_at',
      lead_type: 'lead_type',
      lead_stage: 'lead_stage',
      newsletter_status: 'newsletter_status',
      newsletter_asked_at: 'newsletter_asked_at',
      research_summary: 'research_summary',
      research_timestamp: 'research_timestamp',
    }

    for (const [bodyKey, dbKey] of Object.entries(fieldMap)) {
      if (bodyKey in body) {
        update[dbKey] = body[bodyKey] ?? null
      }
    }

    if (Object.keys(update).length === 0) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
    }

    const { data, error } = await supabase
      .from('contacts')
      .update(update)
      .eq('id', id)
      .select()
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ contact: data })

  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 })

  const { error } = await supabase.from('contacts').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
