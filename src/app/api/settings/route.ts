export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { data } = await supabase.from('crm_settings').select('key, value').eq('user_id', session.id)
  const settings: Record<string, string> = {}
  data?.forEach((r: any) => { settings[r.key] = r.value })
  return NextResponse.json({ settings })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { key, value } = await req.json()
  await supabase.from('crm_settings').upsert({ user_id: session.id, key, value, updated_at: new Date().toISOString() }, { onConflict: 'user_id,key' })
  return NextResponse.json({ ok: true })
}
