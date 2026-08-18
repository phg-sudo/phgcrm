export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { getGoogleToken } from '@/lib/google-token'

// Business hours: 9am - 5pm, Mon-Fri
const WORK_START = 9   // 9am
const WORK_END = 17    // 5pm
const SLOT_DURATION = 45 // minutes per meeting slot

function getWorkingDays(startDate: Date, count: number): Date[] {
  const days: Date[] = []
  const d = new Date(startDate)
  // Skip today if after 3pm
  if (d.getHours() >= 15) d.setDate(d.getDate() + 1)

  while (days.length < count) {
    const day = d.getDay()
    if (day !== 0 && day !== 6) days.push(new Date(d)) // Mon-Fri only
    d.setDate(d.getDate() + 1)
  }
  return days
}

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const daysAhead = parseInt(searchParams.get('days') || '7')
  const slotsNeeded = parseInt(searchParams.get('slots') || '3')

  const accessToken = await getGoogleToken(session.id)
  if (!accessToken) {
    return NextResponse.json({ error: 'Gmail not connected' }, { status: 401 })
  }

  try {
    const timeMin = new Date().toISOString()
    const timeMax = new Date(Date.now() + daysAhead * 86400000).toISOString()

    // Get existing calendar events (busy times)
    const calRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=100&singleEvents=true&orderBy=startTime`,
      { headers: { 'Authorization': `Bearer ${accessToken}` } }
    )
    const calData = await calRes.json()
    if (!calRes.ok) throw new Error(calData.error?.message || 'Calendar API error')

    // Build busy periods
    const busyPeriods = (calData.items || [])
      .filter((e: any) => e.status !== 'cancelled' && e.start?.dateTime)
      .map((e: any) => ({
        start: new Date(e.start.dateTime).getTime(),
        end: new Date(e.end.dateTime).getTime(),
      }))

    // Find available slots
    const availableSlots: { start: string; end: string; display: string }[] = []
    const workingDays = getWorkingDays(new Date(), daysAhead)

    for (const day of workingDays) {
      if (availableSlots.length >= slotsNeeded) break

      // Try slots throughout the workday
      for (let hour = WORK_START; hour < WORK_END - 1; hour++) {
        for (const minute of [0, 30]) {
          if (availableSlots.length >= slotsNeeded) break

          const slotStart = new Date(day)
          slotStart.setHours(hour, minute, 0, 0)
          const slotEnd = new Date(slotStart.getTime() + SLOT_DURATION * 60000)

          // Skip if slot is in the past
          if (slotStart.getTime() < Date.now() + 3600000) continue // 1hr buffer

          // Check if slot conflicts with any busy period
          const hasConflict = busyPeriods.some(busy =>
            slotStart.getTime() < busy.end && slotEnd.getTime() > busy.start
          )

          if (!hasConflict) {
            // Format display time
            const dayName = slotStart.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })
            const startTime = slotStart.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
            const endTime = slotEnd.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })

            availableSlots.push({
              start: slotStart.toISOString(),
              end: slotEnd.toISOString(),
              display: `${dayName} ${startTime}–${endTime}`
            })
            break // one slot per hour block
          }
        }
      }
    }

    return NextResponse.json({ slots: availableSlots })
  } catch(e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
