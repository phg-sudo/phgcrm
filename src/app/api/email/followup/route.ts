export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

// Template library — no AI needed for standard follow-ups
const TEMPLATES: Record<string, (c: any, slots: string[]) => { subject: string; body: string }> = {

  // Someone Paul met at an event, never followed up
  first_followup: (c, slots) => ({
    subject: `Great connecting, ${c.name?.split(' ')[0] || c.name}`,
    body: `Hey ${c.name?.split(' ')[0] || c.name},

Really enjoyed our conversation${c.lastNoteText ? ` — especially the part about ${c.lastNoteText.slice(0, 60).split('.')[0].toLowerCase()}` : ''}.

I work with business owners on reducing their tax burden and building wealth outside of traditional markets. Given what you shared, I think there could be a real fit there.

Would love to find 20-30 minutes to explore that. A few times that work on my end:

${slots.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Which of those works, or send me a time that's better for you.

— Paul`
  }),

  // Contact went cold (60-90 days no touch)
  reengagement: (c, slots) => ({
    subject: `Checking in — ${c.name?.split(' ')[0] || c.name}`,
    body: `Hey ${c.name?.split(' ')[0] || c.name},

It's been a while and I wanted to reach back out.

A lot's been moving in the tax strategy and alternative investment space — stuff that's directly relevant for business owners at your level.

Worth a quick call to catch up? I have a few openings:

${slots.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Let me know what works.

— Paul`
  }),

  // Warm lead, high engagement score, time to propose meeting
  schedule_meeting: (c, slots) => ({
    subject: `Let's find a time — ${c.name?.split(' ')[0] || c.name}`,
    body: `Hey ${c.name?.split(' ')[0] || c.name},

Wanted to lock in some time for us to connect properly.

I have a few openings this week:

${slots.map((s, i) => `${i + 1}. ${s}`).join('\n')}

Any of those work, or grab a time directly on my calendar. Looking forward to it.

— Paul`
  }),

  // Referral follow-up
  referral_followup: (c, slots) => ({
    subject: `Following up — introduction from ${c.referredBy || 'a mutual connection'}`,
    body: `Hey ${c.name?.split(' ')[0] || c.name},

Following up on the intro${c.referredBy ? ` from ${c.referredBy}` : ''}. I help business owners in your position build real wealth and reduce what they're paying in taxes — usually finding $50k-$200k in savings they didn't know existed.

Happy to share what that typically looks like on a quick call. Here are a few times:

${slots.map((s, i) => `${i + 1}. ${s}`).join('\n')}

— Paul`
  }),

  // Post-meeting follow-up (after a call or meeting was logged)
  post_meeting: (c, slots) => ({
    subject: `Great talking, ${c.name?.split(' ')[0] || c.name} — next steps`,
    body: `Hey ${c.name?.split(' ')[0] || c.name},

Really enjoyed our conversation earlier. ${c.lastNoteText ? c.lastNoteText.slice(0, 100).split('.')[0] + '.' : 'The things you shared gave me a lot to think about.'}

I'd love to put together a few specific ideas for your situation. Can we set up a proper strategy call?

${slots.map((s, i) => `${i + 1}. ${s}`).join('\n')}

— Paul`
  }),
}

// Determine best template based on contact status
function pickTemplate(c: any): string {
  const days = c.daysSince || 999
  const source = (c.sourceFolder || '').toLowerCase()
  const hasHadMeeting = c.meetingCount > 0

  if (hasHadMeeting && days <= 7) return 'post_meeting'
  if (source.includes('referral')) return 'referral_followup'
  if (days >= 60) return 'reengagement'
  if (c.engagementScore >= 60) return 'schedule_meeting'
  return 'first_followup'
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const contactId = searchParams.get('contact_id')

  try {
    let query = supabase.from('contacts').select('*')
    if (contactId) {
      query = query.eq('id', contactId)
    } else {
      // Return contacts that need follow-up
      // No contact in 7-150 days, not already scheduled
      query = query.not('last_contact', 'is', null)
    }

    const { data: contacts } = await query

    const needsFollowup = (contacts || []).filter((c: any) => {
      if (!c.last_contact) return true
      const days = Math.floor((Date.now() - new Date(c.last_contact).getTime()) / 86400000)
      c.daysSince = days
      return days >= 7 && days <= 150 && c.email // has email and needs touch
    }).sort((a: any, b: any) => b.daysSince - a.daysSince).slice(0, 20)

    return NextResponse.json({ contacts: needsFollowup })
  } catch(e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { contactId, slots, templateKey } = await req.json()
  if (!contactId) return NextResponse.json({ error: 'contactId required' }, { status: 400 })

  const { data: contact } = await supabase.from('contacts').select('*').eq('id', contactId).single()
  if (!contact) return NextResponse.json({ error: 'Contact not found' }, { status: 404 })

  const days = contact.last_contact
    ? Math.floor((Date.now() - new Date(contact.last_contact).getTime()) / 86400000)
    : 999

  contact.daysSince = days

  const key = templateKey || pickTemplate(contact)
  const templateFn = TEMPLATES[key] || TEMPLATES.first_followup
  const slotStrings = (slots || []).map((s: any) => s.display || s)
  const template = templateFn(contact, slotStrings)

  return NextResponse.json({
    subject: template.subject,
    body: template.body,
    templateUsed: key,
    contact: {
      id: contact.id,
      name: contact.name,
      email: contact.email,
      daysSince: days,
      engagementScore: contact.engagement_score
    }
  })
}
