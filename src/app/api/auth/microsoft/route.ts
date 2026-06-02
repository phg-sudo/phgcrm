export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const clientId = process.env.MICROSOFT_CLIENT_ID
  const redirectUri = `${process.env.NEXTAUTH_URL}/api/auth/microsoft/callback`

  if (!clientId) {
    return NextResponse.json({ error: 'MICROSOFT_CLIENT_ID not configured in environment variables' }, { status: 500 })
  }

  const scopes = [
    'openid', 'profile', 'email', 'offline_access',
    'Notes.Read', 'Calendars.Read', 'Mail.Read', 'User.Read'
  ].join(' ')

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes,
    response_mode: 'query',
  })

  return NextResponse.redirect(`https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params}`)
}
