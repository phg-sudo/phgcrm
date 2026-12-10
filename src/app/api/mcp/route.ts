export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { safeEqual, toolsForScope, SCOPE_FULL, groupCounts } from '@/lib/mcp-access'

const BASE_URL = process.env.NEXTAUTH_URL || 'https://phgcrmv.vercel.app'

// ── MCP Authentication — supports OAuth tokens + legacy MCP_SECRET ───
// Returns the token's scope string, or null if not authorized.
async function verifyMCPAuth(req: NextRequest): Promise<string | null> {
  const auth = req.headers.get('authorization') || ''
  const token = auth.replace('Bearer ', '').trim()
  if (!token) return null

  // Legacy: static MCP_SECRET (for Claude Desktop / API usage).
  // It is FULL access (all tools, read and write) and has no scope. Keep it secret;
  // read-only access must use an OAuth token with scope crm:read.
  if (process.env.MCP_SECRET && safeEqual(token, process.env.MCP_SECRET)) return SCOPE_FULL

  // OAuth: verify token against database
  const { data } = await supabase
    .from('oauth_tokens')
    .select('id, expires_at, scope')
    .eq('access_token', token)
    .single()

  if (!data) return null
  if (new Date(data.expires_at) < new Date()) return null
  return data.scope // toolsForScope decides what a missing scope means
}

// ── Tool definitions (what Claude sees) ─────────────────────────────
const TOOLS = [
  {
    name: 'list_contacts',
    description: 'List contacts from the PHG CRM. Can filter by source folder, decay status, or minimum engagement score. Returns scored contacts sorted by engagement.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'Max contacts to return (default 20, max 100)' },
        folder: { type: 'string', description: 'Filter by source folder e.g. GoBundance, Referral, Mastermind' },
        min_score: { type: 'number', description: 'Minimum engagement score (0-100)' },
        decaying: { type: 'boolean', description: 'If true, only return contacts with 60+ days since last contact' },
        search: { type: 'string', description: 'Search by name, company, or notes' },
      }
    }
  },
  {
    name: 'get_contact',
    description: 'Get full details for a specific contact including scores, notes, tags, and recent interactions.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Contact name to search for' },
        id: { type: 'string', description: 'Contact UUID (use if you have it)' },
      }
    }
  },
  {
    name: 'list_tasks',
    description: 'List pending follow-up tasks, optionally for a specific contact.',
    inputSchema: {
      type: 'object',
      properties: {
        contact_name: { type: 'string', description: 'Filter tasks for a specific contact' },
        overdue_only: { type: 'boolean', description: 'Only return overdue tasks' },
      }
    }
  },
  {
    name: 'get_focus_list',
    description: "Get this week's focus list — the 10 priority contacts Paul should reach out to this week.",
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'list_interactions',
    description: 'Get recent interaction history for a contact.',
    inputSchema: {
      type: 'object',
      required: ['contact_name'],
      properties: {
        contact_name: { type: 'string', description: 'Contact name' },
        limit: { type: 'number', description: 'Number of interactions to return (default 10)' },
      }
    }
  },
  {
    name: 'add_note',
    description: 'Add a note or log an interaction for a contact. Also updates their last contact date.',
    inputSchema: {
      type: 'object',
      required: ['contact_name', 'note'],
      properties: {
        contact_name: { type: 'string', description: 'Contact name' },
        note: { type: 'string', description: 'The note or interaction summary to add' },
        type: {
          type: 'string',
          description: 'Type of interaction',
          enum: ['note', 'email', 'call', 'text', 'meeting', 'linkedin']
        },
      }
    }
  },
  {
    name: 'add_task',
    description: 'Add a follow-up task for a contact.',
    inputSchema: {
      type: 'object',
      required: ['contact_name', 'task'],
      properties: {
        contact_name: { type: 'string', description: 'Contact name' },
        task: { type: 'string', description: 'Task description e.g. Send deck, Follow up on intro' },
        due_date: { type: 'string', description: 'Due date in YYYY-MM-DD format' },
      }
    }
  },
  {
    name: 'mark_contacted',
    description: 'Mark a contact as contacted today. Updates their last contact date and logs the outreach.',
    inputSchema: {
      type: 'object',
      required: ['contact_name'],
      properties: {
        contact_name: { type: 'string', description: 'Contact name' },
        channel: {
          type: 'string',
          description: 'How you reached out',
          enum: ['email', 'call', 'text', 'meeting', 'linkedin', 'other']
        },
        note: { type: 'string', description: 'Optional note about the outreach' },
      }
    }
  },
  {
    name: 'add_contact',
    description: 'Add a new contact to the CRM.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Full name' },
        email: { type: 'string', description: 'Email address' },
        phone: { type: 'string', description: 'Phone number' },
        company: { type: 'string', description: 'Company name' },
        title: { type: 'string', description: 'Job title' },
        source_folder: { type: 'string', description: 'Source e.g. GoBundance, Referral, Podcast Guest' },
        notes: { type: 'string', description: 'Initial notes about this contact' },
      }
    }
  },
  {
    name: 'contact_counts',
    description: 'Counts of contacts grouped by industry or lead stage. No names or ids. Groups under 5 are merged into "other (under 5)".',
    inputSchema: {
      type: 'object',
      required: ['group_by'],
      properties: {
        group_by: { type: 'string', enum: ['industry', 'stage'], description: 'Column to group by' },
      }
    }
  },
  {
    name: 'get_daily_stats',
    description: "Get today's activity stats — how many contacts added and outreach actions logged today vs the 5/day goal.",
    inputSchema: { type: 'object', properties: {} }
  },
]

// ── Helper: find contact by name ─────────────────────────────────────
async function findContact(name: string): Promise<any | null> {
  const { data } = await supabase
    .from('contacts')
    .select('*')
    .ilike('name', `%${name}%`)
    .limit(1)
    .single()
  return data || null
}

// ── Scoring helper ────────────────────────────────────────────────────
function daysSince(dateStr: string | null): number {
  if (!dateStr) return 999
  const d = new Date(dateStr)
  if (isNaN(d.getTime())) return 999
  return Math.floor((Date.now() - d.getTime()) / 86400000)
}

// ── Tool execution ────────────────────────────────────────────────────
async function executeTool(name: string, input: any): Promise<any> {

  if (name === 'list_contacts') {
    const limit = Math.min(input.limit || 20, 100)
    let query = supabase.from('contacts').select('*').limit(limit)

    if (input.folder) query = query.ilike('source_folder', `%${input.folder}%`)
    if (input.search) query = query.or(`name.ilike.%${input.search}%,company.ilike.%${input.search}%,notes.ilike.%${input.search}%`)

    const { data: contacts } = await query
    if (!contacts) return { contacts: [] }

    let results = contacts.map((c: any) => ({
      id: c.id,
      name: c.name,
      company: c.company,
      title: c.title,
      email: c.email,
      phone: c.phone,
      source_folder: c.source_folder,
      days_since_contact: daysSince(c.last_contact),
      last_contact: c.last_contact,
      engagement_score: c.engagement_score,
      client_potential_score: c.client_potential_score,
      referral_score: c.referral_score,
      notes: c.notes?.slice(0, 200),
      tags: c.tags,
    }))

    if (input.decaying) results = results.filter((c: any) => c.days_since_contact >= 60)
    if (input.min_score) results = results.filter((c: any) => (c.engagement_score || 0) >= input.min_score)

    results.sort((a: any, b: any) => (b.engagement_score || 0) - (a.engagement_score || 0))
    return { contacts: results, total: results.length }
  }

  if (name === 'get_contact') {
    let contact: any = null
    if (input.id) {
      const { data } = await supabase.from('contacts').select('*').eq('id', input.id).single()
      contact = data
    } else if (input.name) {
      contact = await findContact(input.name)
    }
    if (!contact) return { error: 'Contact not found' }

    // Get recent interactions
    const { data: interactions } = await supabase
      .from('contact_interactions')
      .select('*')
      .eq('contact_id', contact.id)
      .order('occurred_at', { ascending: false })
      .limit(5)

    // Get tasks
    const { data: tasks } = await supabase
      .from('contact_tasks')
      .select('*')
      .eq('contact_id', contact.id)
      .eq('completed', false)

    return {
      contact: {
        ...contact,
        days_since_contact: daysSince(contact.last_contact),
      },
      recent_interactions: interactions || [],
      pending_tasks: tasks || [],
    }
  }

  if (name === 'list_tasks') {
    let query = supabase
      .from('contact_tasks')
      .select('*, contacts(name, email)')
      .eq('completed', false)
      .order('due_date', { ascending: true })

    if (input.contact_name) {
      const contact = await findContact(input.contact_name)
      if (contact) query = query.eq('contact_id', contact.id)
    }

    const { data: tasks } = await query
    let results = tasks || []

    if (input.overdue_only) {
      const today = new Date().toISOString().slice(0, 10)
      results = results.filter((t: any) => t.due_date && t.due_date < today)
    }

    return { tasks: results, total: results.length }
  }

  if (name === 'get_focus_list') {
    const monday = new Date()
    const day = monday.getDay()
    monday.setDate(monday.getDate() - day + (day === 0 ? -6 : 1))
    const weekStart = monday.toISOString().slice(0, 10)

    const { data } = await supabase
      .from('focus_list')
      .select('*, contacts(*)')
      .eq('week_start', weekStart)

    const items = (data || []).map((f: any) => ({
      contact_name: f.contacts?.name,
      email: f.contacts?.email,
      company: f.contacts?.company,
      source_folder: f.contacts?.source_folder,
      completed: f.completed,
      pinned_by_user: f.pinned_by_user,
      days_since_contact: daysSince(f.contacts?.last_contact),
    }))

    return {
      week_start: weekStart,
      focus_list: items,
      completed: items.filter((i: any) => i.completed).length,
      total: items.length,
    }
  }

  if (name === 'list_interactions') {
    const contact = await findContact(input.contact_name)
    if (!contact) return { error: `Contact "${input.contact_name}" not found` }

    const { data } = await supabase
      .from('contact_interactions')
      .select('*')
      .eq('contact_id', contact.id)
      .order('occurred_at', { ascending: false })
      .limit(input.limit || 10)

    return {
      contact_name: contact.name,
      interactions: data || [],
    }
  }

  if (name === 'add_note') {
    const contact = await findContact(input.contact_name)
    if (!contact) return { error: `Contact "${input.contact_name}" not found` }

    await supabase.from('contact_interactions').insert({
      contact_id: contact.id,
      type: input.type || 'note',
      summary: input.note,
      occurred_at: new Date().toISOString(),
    })

    await supabase.from('contacts').update({
      last_contact: new Date().toISOString().slice(0, 10),
      notes: contact.notes
        ? contact.notes + '\n\n' + new Date().toLocaleDateString() + ': ' + input.note
        : input.note,
    }).eq('id', contact.id)

    return { ok: true, message: `Note added to ${contact.name}` }
  }

  if (name === 'add_task') {
    const contact = await findContact(input.contact_name)
    if (!contact) return { error: `Contact "${input.contact_name}" not found` }

    await supabase.from('contact_tasks').insert({
      contact_id: contact.id,
      title: input.task,
      due_date: input.due_date || null,
    })

    return { ok: true, message: `Task "${input.task}" added for ${contact.name}` }
  }

  if (name === 'mark_contacted') {
    const contact = await findContact(input.contact_name)
    if (!contact) return { error: `Contact "${input.contact_name}" not found` }

    const today = new Date().toISOString().slice(0, 10)

    await supabase.from('contacts').update({
      last_contact: today,
    }).eq('id', contact.id)

    await supabase.from('contact_interactions').insert({
      contact_id: contact.id,
      type: input.channel || 'other',
      summary: input.note || `Contacted via ${input.channel || 'other'}`,
      occurred_at: new Date().toISOString(),
    })

    // Track daily activity
    const { data: existing } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()
    if (existing) {
      await supabase.from('daily_activity').update({ outreach_actions: (existing.outreach_actions || 0) + 1 }).eq('activity_date', today)
    } else {
      await supabase.from('daily_activity').insert({ activity_date: today, contacts_added: 0, outreach_actions: 1 })
    }

    return { ok: true, message: `${contact.name} marked as contacted today via ${input.channel || 'other'}` }
  }

  if (name === 'add_contact') {
    const { data: newContact, error } = await supabase.from('contacts').insert({
      name: input.name,
      email: input.email || null,
      phone: input.phone || null,
      company: input.company || null,
      title: input.title || null,
      source_folder: input.source_folder || null,
      notes: input.notes || null,
      last_contact: null,
    }).select().single()

    if (error) return { error: error.message }

    // Track daily activity
    const today = new Date().toISOString().slice(0, 10)
    const { data: existing } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()
    if (existing) {
      await supabase.from('daily_activity').update({ contacts_added: (existing.contacts_added || 0) + 1 }).eq('activity_date', today)
    } else {
      await supabase.from('daily_activity').insert({ activity_date: today, contacts_added: 1, outreach_actions: 0 })
    }

    return { ok: true, contact_id: newContact.id, message: `${input.name} added to CRM` }
  }

  if (name === 'contact_counts') {
    // stage = lead_stage. No revenue or state column exists (see PR notes).
    const column = ({ industry: 'industry', stage: 'lead_stage' } as Record<string, string>)[input.group_by]
    if (!column) return { error: 'group_by must be industry or stage' }

    const values: any[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('contacts').select(column).is('deleted_at', null).order('id').range(from, from + 999)
      if (error) return { error: error.message }
      data.forEach((r: any) => values.push(r[column]))
      if (data.length < 1000) break
    }
    return { group_by: input.group_by, total: values.length, groups: groupCounts(values) }
  }

  if (name === 'get_daily_stats') {
    const today = new Date().toISOString().slice(0, 10)
    const { data } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()

    const added = data?.contacts_added || 0
    const outreach = data?.outreach_actions || 0

    return {
      date: today,
      contacts_added: added,
      contacts_goal: 5,
      contacts_remaining: Math.max(0, 5 - added),
      outreach_actions: outreach,
      outreach_goal: 5,
      outreach_remaining: Math.max(0, 5 - outreach),
      contacts_goal_met: added >= 5,
      outreach_goal_met: outreach >= 5,
    }
  }

  return { error: `Unknown tool: ${name}` }
}

// ── MCP Protocol Handler ──────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const scope = await verifyMCPAuth(req)
  if (!scope) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      {
        status: 401,
        headers: {
          'WWW-Authenticate': `Bearer resource_metadata="${BASE_URL}/.well-known/oauth-protected-resource"`,
          'Access-Control-Allow-Origin': '*',
        }
      }
    )
  }

  try {
    const body = await req.json()
    const { method, params, id } = body

    // MCP: initialize
    if (method === 'initialize') {
      return NextResponse.json({
        jsonrpc: '2.0', id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'PHG RelIntel CRM', version: '1.0.0' }
        }
      })
    }

    // MCP: list tools
    const allowed = toolsForScope(scope)

    if (method === 'tools/list') {
      return NextResponse.json({
        jsonrpc: '2.0', id,
        result: { tools: TOOLS.filter(t => allowed.has(t.name)) }
      })
    }

    // MCP: call tool
    if (method === 'tools/call') {
      const toolName = params?.name
      const toolInput = params?.arguments || {}
      if (!allowed.has(toolName)) {
        return NextResponse.json({
          jsonrpc: '2.0', id,
          error: { code: -32001, message: 'Tool not permitted for this token' }
        })
      }
      const result = await executeTool(toolName, toolInput)
      return NextResponse.json({
        jsonrpc: '2.0', id,
        result: {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }]
        }
      })
    }

    return NextResponse.json({
      jsonrpc: '2.0', id,
      error: { code: -32601, message: `Method not found: ${method}` }
    })

  } catch (e: any) {
    return NextResponse.json({
      jsonrpc: '2.0', id: null,
      error: { code: -32700, message: e.message }
    }, { status: 500 })
  }
}

// GET — MCP discovery + proper OAuth 401 for unauthenticated requests
export async function GET(req: NextRequest) {
  const scope = await verifyMCPAuth(req)
  if (!scope) {
    return NextResponse.json(
      { error: 'Unauthorized', resource_metadata: `${BASE_URL}/.well-known/oauth-protected-resource` },
      {
        status: 401,
        headers: {
          'WWW-Authenticate': `Bearer resource_metadata="${BASE_URL}/.well-known/oauth-protected-resource"`,
          'Access-Control-Allow-Origin': '*',
        }
      }
    )
  }
  return NextResponse.json({
    name: 'PHG RelIntel CRM',
    description: 'Read and write contacts, tasks, notes, and activity from the PHG Relationship Intelligence CRM',
    version: '1.0.0',
    endpoint: `${BASE_URL}/api/mcp`,
    tools: TOOLS.filter(t => toolsForScope(scope).has(t.name)).map(t => ({ name: t.name, description: t.description }))
  })
}
