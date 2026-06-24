export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const today = new Date().toISOString().slice(0, 10)
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)

  const { data: todayRow } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()
  const { data: weekRows } = await supabase.from('daily_activity').select('*').gte('activity_date', sevenDaysAgo).order('activity_date', { ascending: true })

  return NextResponse.json({
    today: todayRow || { contacts_added: 0, outreach_actions: 0, activity_date: today },
    last7days: weekRows || []
  })
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { type } = await req.json() // 'contact_added' | 'outreach_action'
  const today = new Date().toISOString().slice(0, 10)

  const { data: existing } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()

  if (existing) {
    const update: any = { updated_at: new Date().toISOString() }
    if (type === 'contact_added') update.contacts_added = (existing.contacts_added || 0) + 1
    if (type === 'outreach_action') update.outreach_actions = (existing.outreach_actions || 0) + 1
    const { data, error } = await supabase.from('daily_activity').update(update).eq('activity_date', today).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ activity: data })
  } else {
    const row: any = { activity_date: today, contacts_added: type === 'contact_added' ? 1 : 0, outreach_actions: type === 'outreach_action' ? 1 : 0 }
    const { data, error } = await supabase.from('daily_activity').insert(row).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ activity: data })
  }
}
