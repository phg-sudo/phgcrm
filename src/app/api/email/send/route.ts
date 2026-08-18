export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'
import { getGoogleToken } from '@/lib/google-token'

// Encode email as RFC 2822 base64 for Gmail API - supports both plain text and HTML
function encodeEmail(opts: {
  to: string
  from: string
  subject: string
  body: string
  isHtml?: boolean
  replyToMessageId?: string
  threadId?: string
}): string {
  const contentType = opts.isHtml
    ? 'text/html; charset=UTF-8'
    : 'text/plain; charset=UTF-8'

  const lines = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    `Subject: ${opts.subject}`,
    `Content-Type: ${contentType}`,
    'MIME-Version: 1.0',
    opts.replyToMessageId ? `In-Reply-To: ${opts.replyToMessageId}` : '',
    opts.replyToMessageId ? `References: ${opts.replyToMessageId}` : '',
    '',
    opts.body
  ].filter(l => l !== undefined)

  const raw = lines.join('\r\n')
  return Buffer.from(raw).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const {
    contactId,
    to,           // recipient email
    subject,
    emailBody,
    asDraft,      // true = save as Gmail draft, false = send immediately
    proposedSlots, // array of { start, end, display } for scheduling emails
    createEvent,   // true = also create calendar event for the accepted slot
    eventSlot,     // { start, end } for the calendar event
    threadId,      // for replies
    replyToMessageId
  } = body

  if (!to || !subject || !emailBody) {
    return NextResponse.json({ error: 'to, subject, and emailBody required' }, { status: 400 })
  }

  const accessToken = await getGoogleToken(session.id)
  if (!accessToken) return NextResponse.json({ error: 'Gmail not connected' }, { status: 401 })

  // Get Paul's email address
  const userRes = await fetch('https://www.googleapis.com/oauth2/v1/userinfo', {
    headers: { 'Authorization': `Bearer ${accessToken}` }
  })
  const userInfo = await userRes.json()
  const fromEmail = userInfo.email || 'me'

  try {
    const encoded = encodeEmail({ to, from: fromEmail, subject, body: emailBody, isHtml: body.isHtml || false, replyToMessageId, threadId })

    let gmailResult: any

    if (asDraft) {
      // Save as Gmail draft — Paul reviews before sending
      const draftRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { raw: encoded, ...(threadId ? { threadId } : {}) } })
      })
      gmailResult = await draftRes.json()
      if (!draftRes.ok) throw new Error(gmailResult.error?.message || 'Failed to create Gmail draft')
    } else {
      // Send immediately
      const sendRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw: encoded, ...(threadId ? { threadId } : {}) })
      })
      gmailResult = await sendRes.json()
      if (!sendRes.ok) throw new Error(gmailResult.error?.message || 'Failed to send email')
    }

    // Create calendar event if scheduling a meeting
    if (createEvent && eventSlot) {
      const eventRes = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          summary: subject,
          start: { dateTime: eventSlot.start, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
          end: { dateTime: eventSlot.end, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
          attendees: [{ email: to }],
          sendUpdates: 'all',
          description: `Meeting scheduled via PHG RelIntel CRM`,
          conferenceData: {
            createRequest: {
              requestId: `phg-${Date.now()}`,
              conferenceSolutionKey: { type: 'hangoutsMeet' }
            }
          }
        })
      })
      const eventData = await eventRes.json()
      if (!eventRes.ok) console.error('Calendar event creation failed:', eventData.error?.message)
    }

    // Log the outreach in CRM interaction timeline
    if (contactId) {
      await supabase.from('contact_interactions').insert({
        contact_id: contactId,
        type: 'email',
        summary: asDraft ? `Draft created: "${subject}"` : `Email sent: "${subject}"`,
        occurred_at: new Date().toISOString()
      })

      // Update last_contact
      await supabase.from('contacts').update({
        last_contact: new Date().toISOString().slice(0, 10)
      }).eq('id', contactId)

      // Track outreach in daily activity
      const today = new Date().toISOString().slice(0, 10)
      const { data: existing } = await supabase.from('daily_activity').select('*').eq('activity_date', today).single()
      if (existing) {
        await supabase.from('daily_activity').update({ outreach_actions: (existing.outreach_actions || 0) + 1 }).eq('activity_date', today)
      } else {
        await supabase.from('daily_activity').insert({ activity_date: today, contacts_added: 0, outreach_actions: 1 })
      }
    }

    return NextResponse.json({
      ok: true,
      mode: asDraft ? 'draft' : 'sent',
      messageId: gmailResult.id
    })
  } catch(e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

