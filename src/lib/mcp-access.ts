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

// ── Scopes and tools ─────────────────────────────────────────────────
export const SCOPE_FULL = 'mcp:tools' // default: read and write tools
export const SCOPE_READ = 'crm:read' // read tools only
const KNOWN_SCOPES = [SCOPE_FULL, SCOPE_READ]

export const READ_TOOLS = [
  'list_contacts', 'get_contact', 'list_tasks', 'get_focus_list',
  'list_interactions', 'get_daily_stats', 'contact_counts',
]
export const WRITE_TOOLS = ['add_note', 'add_task', 'mark_contacted', 'add_contact']

// Validate a requested scope string. Empty means the default. Returns the
// normalised space-separated scope, or null if anything is unknown.
export function normalizeScope(raw: unknown): string | null {
  if (raw === undefined || raw === null || raw === '') return SCOPE_FULL
  if (typeof raw !== 'string') return null
  const parts = Array.from(new Set(raw.split(/\s+/).filter(Boolean)))
  if (parts.length === 0 || !parts.every(p => KNOWN_SCOPES.includes(p))) return null
  return parts.join(' ')
}

// Tools a token may use. A missing scope (old tokens) is the default scope.
// Unknown scopes grant nothing.
export function toolsForScope(scope: unknown): Set<string> {
  const parts = typeof scope === 'string' && scope.trim() ? scope.split(/\s+/) : [SCOPE_FULL]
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
// shortcut: a single small group still shows its own size in "other"; accept for this use.
export function groupCounts(values: unknown[]): { group: string; count: number }[] {
  const counts = new Map<string, { group: string; count: number }>()
  for (const v of values) {
    const label = typeof v === 'string' && v.trim() ? v.trim() : 'unknown'
    const key = label.toLowerCase()
    const row = counts.get(key)
    if (row) row.count++
    else counts.set(key, { group: label, count: 1 })
  }
  const big = [...counts.values()].filter(r => r.count >= MIN_GROUP).sort((a, b) => b.count - a.count)
  const other = [...counts.values()].filter(r => r.count < MIN_GROUP).reduce((n, r) => n + r.count, 0)
  return other ? [...big, { group: OTHER_LABEL, count: other }] : big
}
