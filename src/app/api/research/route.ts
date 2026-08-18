export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

// ── Search using Serper.dev (free: 2,500 searches/month, no CC needed) ─
// Sign up at serper.dev → get API key → add as SERPER_API_KEY in Vercel
async function searchWeb(query: string): Promise<any[]> {
  const apiKey = process.env.SERPER_API_KEY

  if (!apiKey) throw new Error('SERPER_API_KEY not configured in Vercel env vars — sign up free at serper.dev')

  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ q: query, num: 5 })
  })

  const data = await res.json()

  if (!res.ok) {
    throw new Error(`Serper error ${res.status}: ${data.message || JSON.stringify(data)}`)
  }

  return (data.organic || []).slice(0, 5).map((r: any) => ({
    title: r.title || '',
    snippet: r.snippet || '',
    link: r.link || '',
  }))
}

// ── Claude summarization ─────────────────────────────────────────────
async function summarizeWithClaude(contact: any, searchResults: any[]): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new Error('Anthropic API key not configured')

  const snippets = searchResults.map((r: any, i: number) =>
    `[${i + 1}] ${r.title}\n${r.snippet}\nURL: ${r.link}`
  ).join('\n\n')

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 500,
      messages: [{
        role: 'user',
        content: `You are a research assistant for Paul H. Graham, a tax strategist and alternative investment advisor who works with 7-9 figure business owners.

Paul is researching this contact:
- Name: ${contact.name}
- Company: ${contact.company || 'Unknown'}
- Title: ${contact.title || 'Unknown'}
- Industry: ${contact.industry || 'Unknown'}
- Location: ${contact.location || 'Unknown'}

Google search results:

${snippets}

Write a concise research brief (max 200 words) covering:
1. Who they are and what they do
2. Company size and business type (if found)
3. Wealth signals relevant to Paul (business ownership, investments, real estate, tax complexity)
4. LinkedIn or social presence (if found)
5. Any recent news or activity

Only include what was actually found in the results. Skip anything not found. End with "Sources: [URLs used]"`
      }]
    })
  })

  const data = await res.json()
  if (!res.ok) throw new Error(data.error?.message || 'Claude API error')
  return data.content?.[0]?.text || 'No summary generated'
}

// ── Build smart search query ─────────────────────────────────────────
function buildSearchQuery(contact: any): string {
  const parts: string[] = []
  if (contact.name) parts.push(`"${contact.name}"`)
  if (contact.company) parts.push(`"${contact.company}"`)
  if (contact.title) parts.push(contact.title)
  else if (contact.industry) parts.push(contact.industry)
  if (contact.location) parts.push(contact.location.split(',')[0].trim())
  return parts.join(' ')
}

// ── POST — run research ──────────────────────────────────────────────
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { contactId } = await req.json()
    if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

    const { data: contact } = await supabase
      .from('contacts').select('*').eq('id', contactId).single()

    if (!contact) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })
    if (!contact.name) return NextResponse.json({ error: 'Contact has no name' }, { status: 400 })

    const query = buildSearchQuery(contact)
    const searchResults = await searchWeb(query)

    if (!searchResults.length) {
      return NextResponse.json({
        research: `No results found for "${contact.name}". Try adding company, title, or location to this contact first.`,
        query, sources: [], timestamp: new Date().toISOString()
      })
    }

    const summary = await summarizeWithClaude(contact, searchResults)

    // Save to contact
    const existingNotes = contact.notes || ''
    const cleanedNotes = existingNotes.replace(/\n\n--- RESEARCH[\s\S]*?--- END RESEARCH ---/g, '').trim()
    const researchBlock = `\n\n--- RESEARCH (${new Date().toLocaleDateString()}) ---\n${summary}\n--- END RESEARCH ---`
    const updatedNotes = cleanedNotes ? cleanedNotes + researchBlock : researchBlock.trim()

    await supabase.from('contacts').update({
      notes: updatedNotes,
      research_summary: summary,
      research_timestamp: new Date().toISOString(),
      research_query: query,
    }).eq('id', contactId)

    return NextResponse.json({
      ok: true,
      research: summary,
      query,
      sources: searchResults.map((r: any) => ({ title: r.title, url: r.link })),
      timestamp: new Date().toISOString()
    })

  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

// ── GET — get saved research ─────────────────────────────────────────
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const contactId = searchParams.get('contact_id')
  if (!contactId) return NextResponse.json({ error: 'contact_id required' }, { status: 400 })

  const { data } = await supabase
    .from('contacts')
    .select('research_summary, research_timestamp, research_query')
    .eq('id', contactId)
    .single()

  return NextResponse.json({
    research: data?.research_summary || null,
    timestamp: data?.research_timestamp || null,
    query: data?.research_query || null,
  })
}
