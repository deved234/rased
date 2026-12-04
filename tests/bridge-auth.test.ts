import { createHmac } from 'node:crypto'
import { expect, it } from 'vitest'
import { answerChallenge, createHello, createProof, verifyChallenge, verifyProof } from '../src/main/extension/bridgeAuth.js'

const token = 'ab'.repeat(32)
const wrongToken = 'cd'.repeat(32)

it('authenticates both sides with the specified HMAC messages and keeps the token off the wire', () => {
  const hello = createHello()
  const { challenge } = answerChallenge(token, hello)!
  const proof = createProof(token, hello.nonce, challenge)!
  const digest = (message: string) => createHmac('sha256', Buffer.from(token, 'hex')).update(message).digest('hex')
  expect(hello).toEqual({ type: 'bridge-hello', v: 2, nonce: expect.stringMatching(/^[a-f0-9]{64}$/) })
  expect(challenge.proof).toBe(digest(`rased-bridge/server/${hello.nonce}/${challenge.nonce}`))
  expect(proof).toEqual({ type: 'bridge-proof', proof: digest(`rased-bridge/client/${challenge.nonce}/${hello.nonce}`) })
  expect(verifyChallenge(token, hello.nonce, challenge)).toBe(true)
  expect(verifyProof(token, hello.nonce, challenge.nonce, proof)).toBe(true)
  expect(JSON.stringify([hello, challenge, proof])).not.toContain(token)
})

it('refuses to generate a client proof for a broker with the wrong token', () => {
  const hello = createHello()
  const { challenge } = answerChallenge(wrongToken, hello)!
  expect(verifyChallenge(token, hello.nonce, challenge)).toBe(false)
  expect(createProof(token, hello.nonce, challenge)).toBeNull()
})

it('rejects a client proof made with the wrong token or the server proof', () => {
  const hello = createHello()
  const { challenge } = answerChallenge(token, hello)!
  const wrongProof = createHmac('sha256', Buffer.from(wrongToken, 'hex'))
    .update(`rased-bridge/client/${challenge.nonce}/${hello.nonce}`).digest('hex')
  expect(verifyProof(token, hello.nonce, challenge.nonce, { type: 'bridge-proof', proof: wrongProof })).toBe(false)
  expect(verifyProof(token, hello.nonce, challenge.nonce, { type: 'bridge-proof', proof: challenge.proof })).toBe(false)
})

it('rejects malformed frames before comparing proofs', () => {
  const hello = createHello()
  const { challenge } = answerChallenge(token, hello)!
  const proof = createProof(token, hello.nonce, challenge)!
  for (const malformed of [null, [], 'hello', { ...hello, type: 'other' }, { ...hello, v: '2' }, { ...hello, v: 1 }, { ...hello, nonce: 'a'.repeat(32) }, { ...hello, nonce: 42 }, { ...hello, token }]) {
    expect(answerChallenge(token, malformed)).toBeNull()
  }
  for (const malformed of [null, { ...challenge, type: 'bridge-ready' }, { ...challenge, nonce: 'g'.repeat(64) }, { ...challenge, proof: challenge.proof + '\n' }, { ...challenge, proof: 42 }, { ...challenge, token }]) {
    expect(createProof(token, hello.nonce, malformed)).toBeNull()
  }
  for (const malformed of [null, { type: 'bridge-proof' }, { ...proof, proof: '0'.repeat(63) }, { ...proof, type: 'bridge-challenge' }, { ...proof, token }]) {
    expect(verifyProof(token, hello.nonce, challenge.nonce, malformed)).toBe(false)
  }
})

it('uses fresh nonces and rejects proofs replayed in a different exchange', () => {
  const hello = createHello()
  const nextHello = createHello()
  const { challenge } = answerChallenge(token, hello)!
  const { challenge: nextChallenge } = answerChallenge(token, hello)!
  expect(nextHello.nonce).not.toBe(hello.nonce)
  expect(nextChallenge.nonce).not.toBe(challenge.nonce)
  expect(createProof(token, nextHello.nonce, challenge)).toBeNull()
  const proof = createProof(token, hello.nonce, challenge)
  expect(verifyProof(token, hello.nonce, nextChallenge.nonce, proof)).toBe(false)
})
