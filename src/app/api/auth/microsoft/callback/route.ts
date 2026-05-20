export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const error = searchParams.get('error')

  if (error || !code) {
    return NextResponse.redirect(`${process.env.NEXTAUTH_URL}/?integration=onenote&status=error`)
  }

  try {
    const tokenRes = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.MICROSOFT_CLIENT_ID || '',
        client_secret: process.env.MICROSOFT_CLIENT_SECRET || '',
        redirect_uri: `${process.env.NEXTAUTH_URL}/api/auth/microsoft/callback`,
        grant_type: 'authorization_code',
        scope: 'openid profile email offline_access Notes.Read Calendars.Read Mail.Read User.Read'
      })
    })
    const tokens = await tokenRes.json()
    if (!tokenRes.ok) throw new Error(tokens.error_description || 'Token exchange failed')

    const redirectUrl = new URL(`${process.env.NEXTAUTH_URL}/`)
    redirectUrl.searchParams.set('integration', 'onenote')
    redirectUrl.searchParams.set('status', 'connected')
    return NextResponse.redirect(redirectUrl)
  } catch (e: any) {
    return NextResponse.redirect(`${process.env.NEXTAUTH_URL}/?integration=onenote&status=error&msg=${encodeURIComponent(e.message)}`)
  }
}
