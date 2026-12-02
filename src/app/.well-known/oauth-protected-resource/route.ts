export const dynamic = 'force-dynamic'
import { NextResponse } from 'next/server'

export async function GET() {
  const base = process.env.NEXTAUTH_URL || 'https://phgcrmv.vercel.app'
  return NextResponse.json({
    resource: `${base}/api/mcp`,
    authorization_servers: [base],
    scopes_supported: ['mcp:tools', 'crm:read'],
    bearer_methods_supported: ['header'],
  }, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    }
  })
}

