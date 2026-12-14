import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { verifyPkceS256, safeEqual, requireSecret, isBearerAuthorized } from './mcp-access.ts'

const verifier = 'a'.repeat(43)
const challenge = createHash('sha256').update(verifier).digest('base64url')

test('PKCE S256 accepts the matching verifier', () => {
  assert.equal(verifyPkceS256(verifier, challenge), true)
})

test('PKCE S256 rejects missing, wrong or malformed input', () => {
  assert.equal(verifyPkceS256(undefined, challenge), false)
  assert.equal(verifyPkceS256(verifier, ''), false)
  assert.equal(verifyPkceS256(verifier, null), false)
  assert.equal(verifyPkceS256('b'.repeat(43), challenge), false)
  assert.equal(verifyPkceS256('short', createHash('sha256').update('short').digest('base64url')), false)
})

test('safeEqual', () => {
  assert.equal(safeEqual('abc', 'abc'), true)
  assert.equal(safeEqual('abc', 'abd'), false)
  assert.equal(safeEqual('abc', 'abcd'), false)
})

import { normalizeScope, toolsForScope, groupCounts, isSafeRedirectUri, READ_TOOLS, WRITE_TOOLS, OTHER_LABEL } from './mcp-access.ts'

test('normalizeScope keeps known scopes, drops unknown, defaults when none left', () => {
  assert.equal(normalizeScope(undefined), 'mcp:tools')
  assert.equal(normalizeScope(''), 'mcp:tools')
  assert.equal(normalizeScope('crm:read'), 'crm:read')
  assert.equal(normalizeScope('crm:read crm:read'), 'crm:read')
  assert.equal(normalizeScope('crm:read admin'), 'crm:read')
  assert.equal(normalizeScope('openid offline_access'), 'mcp:tools')
  assert.equal(normalizeScope(5), null)
  assert.equal(normalizeScope({}), null)
})

test('isSafeRedirectUri allows https and loopback http only', () => {
  assert.equal(isSafeRedirectUri('https://claude.ai/api/mcp/auth_callback'), true)
  assert.equal(isSafeRedirectUri('http://localhost:3000/cb'), true)
  assert.equal(isSafeRedirectUri('http://evil.example/cb'), false)
  assert.equal(isSafeRedirectUri('javascript:alert(1)'), false)
  assert.equal(isSafeRedirectUri(5), false)
})

test('crm:read can call only read tools', () => {
  const t = toolsForScope('crm:read')
  for (const n of READ_TOOLS) assert.equal(t.has(n), true, n)
  for (const n of WRITE_TOOLS) assert.equal(t.has(n), false, n)
  assert.equal(t.has('contact_counts'), true)
})

test('mcp:tools, missing and combined scopes', () => {
  for (const s of ['mcp:tools', null, undefined]) {
    const t = toolsForScope(s)
    for (const n of [...READ_TOOLS, ...WRITE_TOOLS]) assert.equal(t.has(n), true, n)
  }
  assert.equal(toolsForScope('crm:read mcp:tools').has('add_note'), true)
})

test('unknown, empty, blank and odd-typed scopes grant nothing', () => {
  for (const s of ['bogus', '', '  ', [], {}, 5]) assert.equal(toolsForScope(s).size, 0, JSON.stringify(s))
})

test('array scope is read like a joined string', () => {
  assert.equal(toolsForScope(['crm:read']).has('add_note'), false)
  assert.equal(toolsForScope(['crm:read']).has('list_contacts'), true)
  assert.equal(toolsForScope(['mcp:tools']).has('add_note'), true)
})

test('groupCounts merges groups under 5 and never leaks small groups', () => {
  const vals = [
    ...Array(6).fill('Healthcare'), ...Array(5).fill('healthcare '), // 11, case/space merged
    ...Array(5).fill('Law'),
    ...Array(4).fill('Dental'), 'Tech', 'Tech', null, '',
  ]
  const r = groupCounts(vals)
  assert.deepEqual(r, [
    { group: 'Healthcare', count: 11 },
    { group: 'Law', count: 5 },
    { group: OTHER_LABEL, count: 4 + 2 + 2 },
  ])
  assert.equal(r.every(x => x.group === OTHER_LABEL || x.count >= 5), true)
})

test('groupCounts with nothing small has no other row; empty input is empty', () => {
  assert.deepEqual(groupCounts(Array(5).fill('A')), [{ group: 'A', count: 5 }])
  assert.deepEqual(groupCounts([]), [])
})

test('groupCounts: other is never under 5 and total under 5 shows nothing', () => {
  // one small group of 1 plus a big group of 5: the big group is folded in
  assert.deepEqual(groupCounts([...Array(5).fill('A'), 'B']), [{ group: OTHER_LABEL, count: 6 }])
  assert.deepEqual(groupCounts(['B', 'C']), [])
  assert.deepEqual(groupCounts([...Array(5).fill('A'), ...Array(5).fill('C'), 'B']), [{ group: 'A', count: 5 }, { group: OTHER_LABEL, count: 6 }])
})

test('groupCounts: a real value equal to the other label is mapped to unknown', () => {
  const r = groupCounts(Array(5).fill(OTHER_LABEL))
  assert.deepEqual(r, [{ group: 'unknown', count: 5 }])
})

test('requireSecret throws when unset or empty, returns value otherwise', () => {
  assert.throws(() => requireSecret(undefined, 'X'), /X is not set/)
  assert.throws(() => requireSecret('', 'X'), /X is not set/)
  assert.equal(requireSecret('abc', 'X'), 'abc')
})

test('isBearerAuthorized fails closed when secret unset', () => {
  assert.equal(isBearerAuthorized('Bearer undefined', undefined), false)
  assert.equal(isBearerAuthorized('Bearer ', ''), false)
  assert.equal(isBearerAuthorized(null, 's'), false)
  assert.equal(isBearerAuthorized('Bearer wrong', 's'), false)
  assert.equal(isBearerAuthorized('Bearer s', 's'), true)
})
