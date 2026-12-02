import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { verifyPkceS256, safeEqual } from './mcp-access.ts'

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
