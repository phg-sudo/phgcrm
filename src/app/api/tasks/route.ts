export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const contactId = searchParams.get('contact_id')
  let query = supabase.from('contact_tasks').select('*, contacts(name)').order('due_date', { ascending: true })
  if (contactId) query = query.eq('contact_id', contactId)
  const { data } = await query
  return NextResponse.json({ tasks: data || [] })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { contact_id, title, due_date } = await req.json()
  if (!contact_id || !title) return NextResponse.json({ error: 'contact_id and title required' }, { status: 400 })
  const { data, error } = await supabase.from('contact_tasks').insert({ contact_id, title, due_date: due_date || null }).select('*, contacts(name)').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ task: data })
}

export async function PATCH(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id, completed, title, due_date } = await req.json()
  const update: any = {}
  if (completed !== undefined) { update.completed = completed; update.completed_at = completed ? new Date().toISOString() : null }
  if (title) update.title = title
  if (due_date !== undefined) update.due_date = due_date
  const { data, error } = await supabase.from('contact_tasks').update(update).eq('id', id).select('*, contacts(name)').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ task: data })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await req.json()
  await supabase.from('contact_tasks').delete().eq('id', id)
  return NextResponse.json({ ok: true })
}
