export const dynamic = 'force-dynamic'
import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { randomBytes, createHash } from 'crypto'

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Cache-Control': 'no-store',
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders() })
}

export async function POST(req: NextRequest) {
  try {
    let body: Record<string, string> = {}

    const ct = req.headers.get('content-type') || ''
    if (ct.includes('application/x-www-form-urlencoded')) {
      const text = await req.text()
      const params = new URLSearchParams(text)
      params.forEach((v, k) => { body[k] = v })
    } else {
      body = await req.json()
    }

    const { grant_type, code, redirect_uri, client_id, client_secret, code_verifier } = body

    if (grant_type !== 'authorization_code') {
      return NextResponse.json({ error: 'unsupported_grant_type' }, { status: 400, headers: corsHeaders() })
    }

    if (!code || !client_id) {
      return NextResponse.json({ error: 'invalid_request', error_description: 'Missing code or client_id' }, { status: 400, headers: corsHeaders() })
    }

    // Verify client
    const { data: client } = await supabase
      .from('oauth_clients')
      .select('*')
      .eq('client_id', client_id)
      .single()

    if (!client) {
      return NextResponse.json({ error: 'invalid_client' }, { status: 401, headers: corsHeaders() })
    }

    // Verify auth code
    const { data: authCode } = await supabase
      .from('oauth_codes')
      .select('*')
      .eq('code', code)
      .eq('client_id', client_id)
      .eq('used', false)
      .single()

    if (!authCode) {
      return NextResponse.json({ error: 'invalid_grant', error_description: 'Invalid or expired code' }, { status: 400, headers: corsHeaders() })
    }

    // Check expiry
    if (new Date(authCode.expires_at) < new Date()) {
      return NextResponse.json({ error: 'invalid_grant', error_description: 'Code expired' }, { status: 400, headers: corsHeaders() })
    }

    // Verify PKCE if used
    if (authCode.code_challenge && code_verifier) {
      const verifierHash = createHash('sha256')
        .update(code_verifier)
        .digest('base64url')
      if (verifierHash !== authCode.code_challenge) {
        return NextResponse.json({ error: 'invalid_grant', error_description: 'PKCE verification failed' }, { status: 400, headers: corsHeaders() })
      }
    }

    // Mark code as used
    await supabase.from('oauth_codes').update({ used: true }).eq('id', authCode.id)

    // Issue access token
    const accessToken = randomBytes(32).toString('hex')
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days

    await supabase.from('oauth_tokens').insert({
      access_token: accessToken,
      client_id,
      user_id: authCode.user_id,
      scope: authCode.scope || 'mcp:tools',
      expires_at: expiresAt.toISOString(),
    })

    return NextResponse.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: 30 * 24 * 60 * 60,
      scope: authCode.scope || 'mcp:tools',
    }, { headers: corsHeaders() })

  } catch (e: any) {
    return NextResponse.json({ error: 'server_error', error_description: e.message }, { status: 500, headers: corsHeaders() })
  }
}
