export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { randomBytes } from 'crypto'
import { checkRateLimit } from '@/lib/ratelimit'
import { normalizeScope, isSafeRedirectUri } from '@/lib/mcp-access'

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || req.headers.get('x-real-ip') || 'unknown'
  // shortcut: in-memory per-instance limit, move to a shared store if abused
  if (!checkRateLimit('register:' + ip).allowed) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429, headers: { 'Retry-After': '900' } })
  }
  try {
    const body = await req.json()

    const scope = normalizeScope(body.scope)
    if (!scope) {
      return NextResponse.json({ error: 'invalid_client_metadata', error_description: 'Unknown scope' }, { status: 400 })
    }

    const clientName = String(body.client_name || 'Claude.ai').slice(0, 100)
    const clientId = 'claude-' + randomBytes(12).toString('hex')
    const clientSecret = randomBytes(32).toString('hex')

    const redirectUris: string[] = body.redirect_uris || []
    if (!Array.isArray(redirectUris) || !redirectUris.every(isSafeRedirectUri)) {
      return NextResponse.json({ error: 'invalid_redirect_uri', error_description: 'redirect_uris must be https or loopback http' }, { status: 400 })
    }

    const { error } = await supabase.from('oauth_clients').insert({
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uris: redirectUris,
      client_name: clientName,
      scopes: scope.split(' '),
    })

    if (error) throw new Error(error.message)

    return NextResponse.json({
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uris: redirectUris,
      client_name: clientName,
      scope,
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'client_secret_post',
    }, {
      status: 201,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      }
    })
  } catch (e: any) {
    return NextResponse.json({ error: 'registration_failed', error_description: e.message }, { status: 400 })
  }
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    }
  })
}
