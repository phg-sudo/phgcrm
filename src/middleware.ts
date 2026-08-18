import { NextRequest, NextResponse } from 'next/server'

const COOKIE_NAME = 'phg_session'
const PUBLIC_PATHS = [
  '/login',
  '/api/auth/login',
  '/api/mcp',
  '/api/oauth',
  '/oauth/authorize',
  '/.well-known',
  '/api/test-env',
]

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Allow public paths
  if (PUBLIC_PATHS.some(p => pathname.startsWith(p))) return NextResponse.next()

  // Allow Next.js internals and static files
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/public') ||
    pathname.includes('.')
  ) return NextResponse.next()

  // Check for session cookie
  const token = req.cookies.get(COOKIE_NAME)?.value

  if (!token || token.trim() === '') {
    const loginUrl = new URL('/login', req.url)
    loginUrl.searchParams.set('from', pathname)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)' 
  ],
}
