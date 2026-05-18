// src/lib/ai/drafts.ts
import Anthropic from '@anthropic-ai/sdk'
import { Contact } from '@/types'
import { daysSince } from '@/lib/scoring/engine'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

const SYSTEM_PROMPT = `You are the AI writing assistant for Paul H. Graham, an SEC-registered investment advisor and growth strategist. Paul helps 7–8 figure business owners with tax strategy, alternative investments, and wealth building.

Paul's voice:
- Direct and warm. Short sentences. Third-grade reading level.
- Connects on a human level before any business topic.
- Never cold-sells. Never mentions "investing" or "advising" directly.
- Leads with curiosity, not expertise.
- Ends with a low-friction call-to-action: a question or a soft calendar link.
- References real context from past conversations when available.

If no past context is available, open with a relevant insight tied to their industry or a shared network touchpoint.`

export async function generateDraftMessage(
  contact: Contact,
  channel: string,
  warmthScore: number
): Promise<{ draft: string; needsReview: boolean }> {
  const days = daysSince(contact.lastContactDate)
  const angle = (contact.topicRelevanceScore ?? 50) >= 70
    ? 'tax strategy or cost segregation'
    : 'business growth or alternative investments'

  const contextNote = contact.lastNoteText
    ? `Context from last conversation: ${contact.lastNoteText}`
    : `No prior note available. Use their industry (${contact.industry ?? 'unknown'}) and source folder (${contact.sourceFolder}) for context.`

  const userPrompt = `Draft a ${channel} message to ${contact.name}.
Their role: ${contact.role ?? 'unknown'} at ${contact.company ?? 'unknown company'}.
Their source: ${contact.sourceFolder} (warmth score: ${warmthScore}/100).
${contextNote}
Topic angle: ${angle}.
Days since last contact: ${days >= 999 ? 'unknown' : days}.
${channel === 'text' ? 'Keep it under 3 sentences. Conversational, not formal.' : 'Keep it under 5 sentences. Warm and direct.'}
Do not pitch. Do not mention investments or financial advising explicitly.
End with a question or a soft offer to connect.`

  const message = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 400,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userPrompt }],
  })

  const draft = message.content[0].type === 'text' ? message.content[0].text : ''
  const needsReview = days > 60 || !contact.lastNoteText

  return { draft, needsReview }
}
