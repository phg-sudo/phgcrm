export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const error = searchParams.get('error')

  if (error || !code) {
    return NextResponse.redirect(`${process.env.NEXTAUTH_URL}/?integration=gmail&status=error`)
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: `${process.env.NEXTAUTH_URL}/api/auth/gmail/callback`,
        grant_type: 'authorization_code',
      })
    })
    const tokens = await tokenRes.json()
    if (!tokenRes.ok) throw new Error(tokens.error_description || 'Token exchange failed')

    // In production: store tokens securely (encrypted in DB)
    // For now: redirect with success indicator
    const redirectUrl = new URL(`${process.env.NEXTAUTH_URL}/`)
    redirectUrl.searchParams.set('integration', 'gmail')
    redirectUrl.searchParams.set('status', 'connected')
    return NextResponse.redirect(redirectUrl)
  } catch (e: any) {
    return NextResponse.redirect(`${process.env.NEXTAUTH_URL}/?integration=gmail&status=error&msg=${encodeURIComponent(e.message)}`)
  }
}
