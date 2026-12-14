// Edge-safe HS256 JWT check for middleware (jsonwebtoken needs Node). Pure Web Crypto, no I/O.
const b64urlToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

// True only for a well-formed HS256 token with a valid signature and an unexpired `exp`.
export async function verifySessionJwt(token: string, secret: string | undefined, nowSec = Math.floor(Date.now() / 1000)): Promise<boolean> {
  if (!secret) return false
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return false
    const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])))
    if (header.alg !== 'HS256') return false
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify('HMAC', key, b64urlToBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`))
    if (!ok) return false
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])))
    return typeof payload.exp === 'number' && payload.exp > nowSec
  } catch {
    return false
  }
}
