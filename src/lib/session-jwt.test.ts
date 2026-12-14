import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verifySessionJwt } from './session-jwt.ts'

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
const sign = (payload: object, secret: string, alg = 'HS256') => {
  const data = `${b64({ alg, typ: 'JWT' })}.${b64(payload)}`
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`
}
const now = 1_000_000

test('accepts a valid unexpired token', async () => {
  assert.equal(await verifySessionJwt(sign({ userId: 'u', exp: now + 60 }, 's3cret'), 's3cret', now), true)
})
test('rejects wrong secret, expired, no exp, junk, and unset secret', async () => {
  assert.equal(await verifySessionJwt(sign({ exp: now + 60 }, 'other'), 's3cret', now), false)
  assert.equal(await verifySessionJwt(sign({ exp: now - 1 }, 's3cret'), 's3cret', now), false)
  assert.equal(await verifySessionJwt(sign({ userId: 'u' }, 's3cret'), 's3cret', now), false)
  assert.equal(await verifySessionJwt('x', 's3cret', now), false)
  assert.equal(await verifySessionJwt(sign({ exp: now + 60 }, 's3cret'), undefined, now), false)
  assert.equal(await verifySessionJwt(sign({ exp: now + 60 }, 's3cret', 'none'), 's3cret', now), false)
})
