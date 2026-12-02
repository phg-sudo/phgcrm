export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { verifyPassword } from '@/lib/auth'
import { randomBytes } from 'crypto'
import { normalizeScope } from '@/lib/mcp-access'

export async function GET(req: NextRequest) {
  // Redirect GET requests to the login page
  const url = new URL(req.url)
  const loginUrl = new URL(`${process.env.NEXTAUTH_URL}/oauth/authorize`)
  url.searchParams.forEach((v, k) => loginUrl.searchParams.set(k, v))
  return NextResponse.redirect(loginUrl)
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { email, password, client_id, redirect_uri, state, code_challenge, code_challenge_method, scope } = body

    if (!email || !password || !client_id || !redirect_uri) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'Missing required fields' }, { status: 400 })
    }

    const grantedScope = normalizeScope(scope)
    if (!grantedScope) {
      return NextResponse.json({ error: 'invalid_scope', error_description: 'Unknown scope' }, { status: 400 })
    }

    // PKCE (S256) is required. A missing method defaults to S256 per the old behaviour; 'plain' is refused.
    if (!code_challenge || (code_challenge_method && code_challenge_method !== 'S256')) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'PKCE with code_challenge_method=S256 is required' }, { status: 400 })
    }

    // Verify user credentials
    const { data: user } = await supabase
      .from('crm_users')
      .select('*')
      .eq('email', email.toLowerCase().trim())
      .single()

    if (!user) {
      return NextResponse.json({ error: 'access_denied', error_description: 'Invalid credentials' }, { status: 401 })
    }

    const valid = await verifyPassword(password, user.password_hash)
    if (!valid) {
      return NextResponse.json({ error: 'access_denied', error_description: 'Invalid credentials' }, { status: 401 })
    }

    // Verify client exists
    const { data: client } = await supabase
      .from('oauth_clients')
      .select('*')
      .eq('client_id', client_id)
      .single()

    if (!client) {
      return NextResponse.json({ error: 'invalid_client', error_description: 'Unknown client' }, { status: 401 })
    }

    // Issue authorization code
    const code = randomBytes(32).toString('hex')
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

    await supabase.from('oauth_codes').insert({
      code,
      client_id,
      redirect_uri,
      code_challenge,
      code_challenge_method: 'S256',
      scope: grantedScope,
      user_id: user.id,
      expires_at: expiresAt.toISOString(),
    })

    // Build redirect URL
    const redirectUrl = new URL(redirect_uri)
    redirectUrl.searchParams.set('code', code)
    if (state) redirectUrl.searchParams.set('state', state)

    return NextResponse.json({ redirect_url: redirectUrl.toString() })

  } catch (e: any) {
    return NextResponse.json({ error: 'server_error', error_description: e.message }, { status: 500 })
  }
}
