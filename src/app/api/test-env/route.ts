export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'

export async function GET() {
  const serperKey = process.env.SERPER_API_KEY
  const anthropicKey = process.env.ANTHROPIC_API_KEY

  // Test actual Serper API call
  let serperTest = 'Not tested'
  let serperRaw = ''
  if (serperKey) {
    try {
      const res = await fetch('https://google.serper.dev/search', {
        method: 'POST',
        headers: {
          'X-API-KEY': serperKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ q: 'test', num: 1 })
      })
      const data = await res.json()
      serperRaw = JSON.stringify(data).slice(0, 300)
      serperTest = res.ok ? '✅ Working' : `❌ Error ${res.status}: ${data.message || JSON.stringify(data)}`
    } catch (e: any) {
      serperTest = `❌ Network error: ${e.message}`
    }
  }

  return NextResponse.json({
    SERPER_API_KEY: serperKey
      ? `✅ Present (${serperKey.length} chars) — first 4: ${serperKey.slice(0,4)}...`
      : '❌ MISSING',
    ANTHROPIC_API_KEY: anthropicKey ? '✅ Present' : '❌ MISSING',
    NEXTAUTH_URL: process.env.NEXTAUTH_URL || '❌ Missing',
    NODE_ENV: process.env.NODE_ENV,
    serper_api_test: serperTest,
    serper_raw_response: serperRaw,
  })
}
