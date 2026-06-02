export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

// GET all tags
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data } = await supabase.from('contact_tags').select('*').order('name')
  return NextResponse.json({ tags: data || [] })
}

// POST - create tag OR assign tag to contact
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json()

  // Assign tag to contact
  if (body.contact_id && body.tag_id) {
    const { error } = await supabase.from('contact_tag_map').upsert({ contact_id: body.contact_id, tag_id: body.tag_id })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    await syncTagsToContact(body.contact_id)
    return NextResponse.json({ ok: true })
  }

  // Create new tag
  const { data, error } = await supabase.from('contact_tags').insert({ name: body.name, color: body.color || 'gold' }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ tag: data })
}

// DELETE - remove tag from contact or delete tag entirely
export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await req.json()

  if (body.contact_id && body.tag_id) {
    await supabase.from('contact_tag_map').delete().match({ contact_id: body.contact_id, tag_id: body.tag_id })
    await syncTagsToContact(body.contact_id)
    return NextResponse.json({ ok: true })
  }

  if (body.tag_id) {
    await supabase.from('contact_tags').delete().eq('id', body.tag_id)
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Missing params' }, { status: 400 })
}

// Sync tag names array to contacts.tags for fast display
async function syncTagsToContact(contactId: string) {
  const { data: maps } = await supabase.from('contact_tag_map').select('tag_id, contact_tags(name)').eq('contact_id', contactId)
  const tagNames = (maps || []).map((m: any) => m.contact_tags?.name).filter(Boolean)
  await supabase.from('contacts').update({ tags: tagNames }).eq('id', contactId)
}
