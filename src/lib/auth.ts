import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { supabase } from './supabase'
import { cookies } from 'next/headers'
import { requireSecret } from './mcp-access'

// Lazy so `next build` works without the var; sign/verify fail closed when it is missing.
const jwtSecret = () => requireSecret(process.env.NEXTAUTH_SECRET, 'NEXTAUTH_SECRET')
const COOKIE_NAME = 'phg_session'

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 10)
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash)
}

export function createToken(userId: string) {
  return jwt.sign({ userId }, jwtSecret(), { expiresIn: '30d' })
}

export async function getSession() {
  try {
    const cookieStore = cookies()
    const token = cookieStore.get(COOKIE_NAME)?.value
    if (!token) return null
    const payload = jwt.verify(token, jwtSecret()) as { userId: string }
    const { data: user } = await supabase
      .from('crm_users')
      .select('id, email, name, role')
      .eq('id', payload.userId)
      .single()
    return user || null
  } catch {
    return null
  }
}

export { COOKIE_NAME }
