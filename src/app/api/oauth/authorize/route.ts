export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { verifyPassword } from '@/lib/auth'
import { randomBytes } from 'crypto'
import { checkRateLimit, resetRateLimit } from '@/lib/ratelimit'
import { normalizeScope, scopeList, isSafeRedirectUri } from '@/lib/mcp-access'

export async function GET(req: NextRequest) {
  // Redirect GET requests to the login page
  const url = new URL(req.url)
  const loginUrl = new URL(`${process.env.NEXTAUTH_URL}/oauth/authorize`)
  url.searchParams.forEach((v, k) => loginUrl.searchParams.set(k, v))
  return NextResponse.redirect(loginUrl)
}

export async function POST(req: NextRequest) {
  try {
    // Same limiter as /api/auth/login (separate key). In-memory, so per instance only.
    const ip = 'oauth:' + (req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || 'unknown')
    if (!checkRateLimit(ip).allowed) {
      return NextResponse.json({ error: 'access_denied', error_description: 'Too many attempts. Please wait 15 minutes.' }, { status: 429, headers: { 'Retry-After': '900' } })
    }

    const body = await req.json()
    const { email, password, client_id, redirect_uri, state, code_challenge, code_challenge_method, scope } = body

    if (typeof email !== 'string' || typeof password !== 'string' || typeof client_id !== 'string' || !password || !client_id || !redirect_uri) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'Missing required fields' }, { status: 400 })
    }

    const grantedScope = normalizeScope(scope)
    if (!grantedScope) {
      return NextResponse.json({ error: 'invalid_scope', error_description: 'Unknown scope' }, { status: 400 })
    }

    // PKCE (S256) is required. A missing method defaults to S256 per the old behaviour; 'plain' is refused.
    if (typeof code_challenge !== 'string' || !/^[A-Za-z0-9\-_]{43}$/.test(code_challenge) || (code_challenge_method && code_challenge_method !== 'S256')) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'PKCE with code_challenge_method=S256 is required' }, { status: 400 })
    }

    // Verify the client, redirect_uri and scope before asking for the password.
    const { data: client } = await supabase
      .from('oauth_clients')
      .select('*')
      .eq('client_id', client_id)
      .single()

    if (!client) {
      return NextResponse.json({ error: 'invalid_client', error_description: 'Unknown client' }, { status: 401 })
    }

    // Exact match with a registered URI, and a safe scheme (blocks open redirect and javascript:)
    if (!Array.isArray(client.redirect_uris) || !client.redirect_uris.includes(redirect_uri) || !isSafeRedirectUri(redirect_uri)) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'redirect_uri is not registered for this client' }, { status: 400 })
    }

    // Granted scope may not exceed what the client registered (no registered scopes means default).
    const registered = new Set(scopeList(normalizeScope(scopeList(client.scopes).join(' '))))
    if (!scopeList(grantedScope).every(s => registered.has(s))) {
      return NextResponse.json({ error: 'invalid_scope', error_description: 'Scope not allowed for this client' }, { status: 400 })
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

    resetRateLimit(ip)

    // Issue authorization code
    const code = randomBytes(32).toString('hex')
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

    const { error: insertError } = await supabase.from('oauth_codes').insert({
      code,
      client_id,
      redirect_uri,
      code_challenge,
      code_challenge_method: 'S256',
      scope: grantedScope,
      user_id: user.id,
      expires_at: expiresAt.toISOString(),
    })
    if (insertError) throw new Error('Could not issue code')

    // Build redirect URL
    const redirectUrl = new URL(redirect_uri)
    redirectUrl.searchParams.set('code', code)
    if (state) redirectUrl.searchParams.set('state', state)

    return NextResponse.json({ redirect_url: redirectUrl.toString() })

  } catch (e: any) {
    return NextResponse.json({ error: 'server_error', error_description: e.message }, { status: 500 })
  }
}
