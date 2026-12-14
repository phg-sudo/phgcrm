// Pure helpers for OAuth/MCP access rules. No I/O, so they can be unit tested
// with: npm test
import { createHash, timingSafeEqual } from 'node:crypto'

// Constant-time string compare (secrets, client_secret).
export function safeEqual(a: string, b: string): boolean {
  const x = createHash('sha256').update(a).digest()
  const y = createHash('sha256').update(b).digest()
  return timingSafeEqual(x, y)
}

// Fail closed: a secret env var that is unset or empty is an error, never a default.
export function requireSecret(value: string | undefined, name: string): string {
  if (!value) throw new Error(`${name} is not set`)
  return value
}

// Check an "Authorization: Bearer <secret>" header. False when the secret is unset or empty.
export function isBearerAuthorized(header: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || !header) return false
  return safeEqual(header, `Bearer ${secret}`)
}

// PKCE S256: challenge must equal base64url(sha256(verifier)).
// RFC 7636: verifier is 43-128 chars of [A-Za-z0-9-._~].
export function verifyPkceS256(verifier: unknown, challenge: unknown): boolean {
  if (typeof verifier !== 'string' || typeof challenge !== 'string' || !challenge) return false
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false
  return safeEqual(createHash('sha256').update(verifier).digest('base64url'), challenge)
}

// ── Scopes and tools ─────────────────────────────────────────────────
export const SCOPE_FULL = 'mcp:tools' // default: read and write tools
export const SCOPE_READ = 'crm:read' // read tools only
const KNOWN_SCOPES = [SCOPE_FULL, SCOPE_READ]

export const READ_TOOLS = [
  'list_contacts', 'get_contact', 'list_tasks', 'get_focus_list',
  'list_interactions', 'get_daily_stats', 'contact_counts',
]
export const WRITE_TOOLS = ['add_note', 'add_task', 'mark_contacted', 'add_contact']

// Normalise a requested scope string. Unknown tokens (e.g. openid) are dropped.
// Nothing known left means the default. Returns null only for a non-string.
export function normalizeScope(raw: unknown): string | null {
  if (raw === undefined || raw === null) return SCOPE_FULL
  if (typeof raw !== 'string') return null
  const parts = Array.from(new Set(raw.split(/\s+/).filter(p => KNOWN_SCOPES.includes(p))))
  return parts.length ? parts.join(' ') : SCOPE_FULL
}

// Scope tokens in a stored client/token value (string, array or null).
export function scopeList(v: unknown): string[] {
  const s = Array.isArray(v) ? v.join(' ') : v
  return typeof s === 'string' ? s.split(/\s+/).filter(Boolean) : []
}

// redirect_uri must be https, or http on a loopback host. Blocks javascript: etc.
export function isSafeRedirectUri(uri: unknown): boolean {
  if (typeof uri !== 'string') return false
  try {
    const u = new URL(uri)
    return u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))
  } catch { return false }
}

// Tools a token may use. Only a missing (null/undefined) scope is the default.
// Empty, blank, unknown or non-string scopes grant nothing (fail closed).
export function toolsForScope(scope: unknown): Set<string> {
  const parts = scope === null || scope === undefined ? [SCOPE_FULL] : scopeList(scope)
  const tools = new Set<string>()
  if (parts.includes(SCOPE_READ)) READ_TOOLS.forEach(t => tools.add(t))
  if (parts.includes(SCOPE_FULL)) [...READ_TOOLS, ...WRITE_TOOLS].forEach(t => tools.add(t))
  return tools
}

// ── Aggregate counts ─────────────────────────────────────────────────
export const MIN_GROUP = 5
export const OTHER_LABEL = 'other (under 5)'

// Count values, then merge every group smaller than MIN_GROUP into one
// "other (under 5)" row. Empty values count as "unknown". Case-insensitive.
export function groupCounts(values: unknown[]): { group: string; count: number }[] {
  const counts = new Map<string, { group: string; count: number }>()
  for (const v of values) {
    let label = typeof v === 'string' && v.trim() ? v.trim() : 'unknown'
    if (label.toLowerCase() === OTHER_LABEL) label = 'unknown' // reserve the label
    const key = label.toLowerCase()
    const row = counts.get(key)
    if (row) row.count++
    else counts.set(key, { group: label, count: 1 })
  }
  const big = [...counts.values()].filter(r => r.count >= MIN_GROUP).sort((a, b) => b.count - a.count)
  let other = [...counts.values()].filter(r => r.count < MIN_GROUP).reduce((n, r) => n + r.count, 0)
  // "other" must not expose a small group either: fold in the smallest big group.
  if (other && other < MIN_GROUP) {
    const smallest = big.pop()
    if (!smallest) return [] // total under 5: show no groups
    other += smallest.count
  }
  return other ? [...big, { group: OTHER_LABEL, count: other }] : big
}
