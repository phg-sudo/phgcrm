export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    const body = await req.json()
    const { contactName, title, company, sourceFolder, warmth, contextNote, angle, daysSince, channel } = body

    const apiKey = req.headers.get('x-api-key') || process.env.ANTHROPIC_API_KEY
    if (!apiKey) return NextResponse.json({ error: 'No API key configured' }, { status: 401 })

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 400,
        system: `You are the AI writing assistant for Paul H. Graham, an SEC-registered investment advisor. Paul helps 7–8 figure business owners with tax strategy, alternative investments, and wealth building.\n\nPaul's voice: Direct and warm. Short sentences. Connects on a human level before any business topic. Never cold-sells. Leads with curiosity. Ends with a low-friction CTA. References real context when available.`,
        messages: [{
          role: 'user',
          content: `Draft a ${channel} message to ${contactName}.\nRole: ${title||'unknown'} at ${company||'unknown company'}.\nSource: ${sourceFolder} (warmth: ${warmth}/100).\n${contextNote}\nTopic angle: ${angle}.\nDays since last contact: ${daysSince}.\n${channel==='text'?'Under 3 sentences. Conversational.':'Under 5 sentences. Warm and direct.'}\nDo not pitch. End with a question or soft offer to connect.`
        }]
      })
    })

    const data = await res.json()
    if (!res.ok) throw new Error(data.error?.message || 'Anthropic API error')
    const draft = data.content?.[0]?.text || ''
    return NextResponse.json({ draft })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
