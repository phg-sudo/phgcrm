export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

function getMonday(d: Date) {
  const date = new Date(d)
  const day = date.getDay()
  const diff = date.getDate() - day + (day === 0 ? -6 : 1)
  date.setDate(diff)
  return date.toISOString().slice(0, 10)
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const weekStart = getMonday(new Date())

  const { data: pinned } = await supabase
    .from('focus_list')
    .select('*, contacts(*)')
    .eq('week_start', weekStart)

  return NextResponse.json({ weekStart, focusList: pinned || [] })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { contact_id, pinned_by_user } = await req.json()
  if (!contact_id) return NextResponse.json({ error: 'contact_id required' }, { status: 400 })

  const weekStart = getMonday(new Date())

  const { data, error } = await supabase
    .from('focus_list')
    .upsert({ contact_id, week_start: weekStart, pinned_by_user: pinned_by_user ?? true }, { onConflict: 'contact_id,week_start' })
    .select('*, contacts(*)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ entry: data })
}

export async function PATCH(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id, completed } = await req.json()
  const { data, error } = await supabase
    .from('focus_list')
    .update({ completed, completed_at: completed ? new Date().toISOString() : null })
    .eq('id', id)
    .select('*, contacts(*)')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ entry: data })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await req.json()
  await supabase.from('focus_list').delete().eq('id', id)
  return NextResponse.json({ ok: true })
}
