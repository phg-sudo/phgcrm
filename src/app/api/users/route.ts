export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession, hashPassword } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data } = await supabase.from('crm_users').select('id, email, name, role, created_at, last_login').order('created_at')
  return NextResponse.json({ users: data || [] })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { email, name, password, role } = await req.json()
  if (!email || !name || !password) return NextResponse.json({ error: 'Email, name and password required' }, { status: 400 })
  const hash = await hashPassword(password)
  const { data, error } = await supabase.from('crm_users').insert({ email: email.toLowerCase(), name, password_hash: hash, role: role || 'user' }).select('id, email, name, role').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ user: data })
}

export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await req.json()
  if (id === session.id) return NextResponse.json({ error: 'Cannot delete yourself' }, { status: 400 })
  await supabase.from('crm_users').delete().eq('id', id)
  return NextResponse.json({ ok: true })
}
