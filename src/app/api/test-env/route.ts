export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'

export async function GET() {
  // Shows which env vars are present without revealing values
  return NextResponse.json({
    SERPER_API_KEY: process.env.SERPER_API_KEY ? `✅ Present (${process.env.SERPER_API_KEY.length} chars)` : '❌ MISSING',
    SERPAPI_KEY: process.env.SERPAPI_KEY ? `✅ Present (${process.env.SERPAPI_KEY.length} chars)` : '❌ Missing',
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY ? `✅ Present` : '❌ MISSING',
    NEXTAUTH_URL: process.env.NEXTAUTH_URL || '❌ Missing',
    GOOGLE_SEARCH_API_KEY: process.env.GOOGLE_SEARCH_API_KEY ? '✅ Present' : '❌ Missing',
    NODE_ENV: process.env.NODE_ENV,
  })
}

