export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

// ── Google Custom Search ─────────────────────────────────────────────
async function googleSearch(query: string): Promise<any[]> {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY
  const cx = process.env.GOOGLE_SEARCH_CX // Custom Search Engine ID

  if (!apiKey || !cx) throw new Error('Google Search API not configured')

  const url = `https://www.googleapis.com/customsearch/v1?key=${apiKey}&cx=${cx}&q=${encodeURIComponent(query)}&num=5`
  const res = await fetch(url)
  const data = await res.json()

  if (!res.ok) throw new Error(data.error?.message || 'Google Search failed')
  return data.items || []
}

// ── Claude summarization ─────────────────────────────────────────────
async function summarizeWithClaude(contact: any, searchResults: any[]): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY
  if (!apiKey) throw new Error('Anthropic API key not configured')

  const snippets = searchResults.map((r: any, i: number) =>
    `[${i + 1}] ${r.title}\n${r.snippet}\nURL: ${r.link}`
  ).join('\n\n')

  const prompt = `You are a research assistant for Paul H. Graham, a tax strategist and alternative investment advisor who works with 7-9 figure business owners.

Paul is researching this contact for potential outreach:
- Name: ${contact.name}
- Company: ${contact.company || 'Unknown'}
- Title: ${contact.title || 'Unknown'}
- Industry: ${contact.industry || 'Unknown'}
- Location: ${contact.location || 'Unknown'}

Here are Google search results about this person:

${snippets}

Write a concise research brief (max 200 words) covering:
1. Who they are and what they do
2. Company size and business type (if found)
3. Any relevant signals for Paul (wealth indicators, business ownership, investments, tax complexity)
4. LinkedIn or social presence (if found)
5. Any recent news or activity

Be factual. Only include what was actually found. If something wasn't found, skip it.
Do NOT include speculation. End with "Sources: [list the URLs used]"`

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
      messages: [{ role: 'user', content: prompt }]
    })
  })

  const data = await res.json()
  if (!res.ok) throw new Error(data.error?.message || 'Claude API error')
  return data.content?.[0]?.text || 'No summary generated'
}

// ── Build smart search query ─────────────────────────────────────────
function buildSearchQuery(contact: any): string {
  const parts: string[] = []

  // Always include name — quoted for exact match
  if (contact.name) parts.push(`"${contact.name}"`)

  // Add company if available
  if (contact.company) parts.push(`"${contact.company}"`)

  // Add title or industry for specificity
  if (contact.title) parts.push(contact.title)
  else if (contact.industry) parts.push(contact.industry)

  // Add location to narrow results
  if (contact.location) parts.push(contact.location.split(',')[0].trim())

  return parts.join(' ')
}

// ── POST — run research on a contact ────────────────────────────────
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const { contactId } = await req.json()
    if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

    // Get contact
    const { data: contact } = await supabase
      .from('contacts')
      .select('*')
      .eq('id', contactId)
      .single()

    if (!contact) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })
    if (!contact.name) return NextResponse.json({ error: 'Contact has no name' }, { status: 400 })

    // Build query and search
    const query = buildSearchQuery(contact)
    const searchResults = await googleSearch(query)

    if (!searchResults.length) {
      return NextResponse.json({
        research: `No results found for "${query}". Try adding more details like company or location to this contact.`,
        query,
        sources: [],
        timestamp: new Date().toISOString()
      })
    }

    // Summarize with Claude
    const summary = await summarizeWithClaude(contact, searchResults)

    // Save research to contact notes field as a research block
    const researchBlock = `\n\n--- RESEARCH (${new Date().toLocaleDateString()}) ---\n${summary}\n--- END RESEARCH ---`

    // Append to existing notes without overwriting
    const existingNotes = contact.notes || ''
    // Remove old research block if exists
    const cleanedNotes = existingNotes.replace(/\n\n--- RESEARCH[\s\S]*?--- END RESEARCH ---/g, '').trim()
    const updatedNotes = cleanedNotes ? cleanedNotes + researchBlock : researchBlock.trim()

    await supabase
      .from('contacts')
      .update({
        notes: updatedNotes,
        research_summary: summary,
        research_timestamp: new Date().toISOString(),
        research_query: query,
      })
      .eq('id', contactId)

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

// ── GET — get saved research for a contact ───────────────────────────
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
