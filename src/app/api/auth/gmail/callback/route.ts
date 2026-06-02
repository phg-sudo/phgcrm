export const dynamic = 'force-dynamic'

import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { getSession } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  const error = searchParams.get('error')

  if (error || !code) return NextResponse.redirect(`${process.env.NEXTAUTH_URL}/?integration=gmail&status=error`)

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

    // Store tokens in DB linked to session user
    const session = await getSession()
    if (session) {
      tokens.expiry_date = Date.now() + (tokens.expires_in * 1000)
      await supabase.from('crm_settings').upsert([
        { user_id: session.id, key: 'google_tokens', value: JSON.stringify(tokens), updated_at: new Date().toISOString() },
        { user_id: session.id, key: 'gmail_connected', value: 'true', updated_at: new Date().toISOString() },
      ], { onConflict: 'user_id,key' })
    }

    return NextResponse.redirect(`${process.env.NEXTAUTH_URL}/?integration=gmail&status=connected`)
  } catch(e: any) {
    return NextResponse.redirect(`${process.env.NEXTAUTH_URL}/?integration=gmail&status=error&msg=${encodeURIComponent(e.message)}`)
  }
}
