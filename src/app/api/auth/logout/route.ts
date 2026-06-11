export const dynamic = 'force-dynamic'

import { NextResponse } from 'next/server'

const COOKIE_NAME = 'phg_session'

export async function POST() {
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
    expires: new Date(0),
  })
  return res
}
