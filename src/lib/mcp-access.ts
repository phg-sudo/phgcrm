// Pure helpers for OAuth/MCP access rules. No I/O, so they can be unit tested
// with: npm test
import { createHash, timingSafeEqual } from 'node:crypto'

// Constant-time string compare (secrets, client_secret).
export function safeEqual(a: string, b: string): boolean {
  const x = createHash('sha256').update(a).digest()
  const y = createHash('sha256').update(b).digest()
  return timingSafeEqual(x, y)
}

// PKCE S256: challenge must equal base64url(sha256(verifier)).
// RFC 7636: verifier is 43-128 chars of [A-Za-z0-9-._~].
export function verifyPkceS256(verifier: unknown, challenge: unknown): boolean {
  if (typeof verifier !== 'string' || typeof challenge !== 'string' || !challenge) return false
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false
  return safeEqual(createHash('sha256').update(verifier).digest('base64url'), challenge)
}
