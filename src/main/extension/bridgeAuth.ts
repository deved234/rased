import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

interface BridgeHello { type: 'bridge-hello'; v: 2; nonce: string }
interface BridgeChallenge { type: 'bridge-challenge'; proof: string; nonce: string }
interface BridgeProof { type: 'bridge-proof'; proof: string }

const hex32 = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)
const randomNonce = () => randomBytes(32).toString('hex')

function frame(value: unknown, type: string, fields: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length + 1 && Object.hasOwn(value, 'type') &&
    (value as Record<string, unknown>).type === type && fields.every(field => Object.hasOwn(value, field))
}

function hmac(token: string, role: 'server' | 'client', first: string, second: string): Buffer {
  return createHmac('sha256', Buffer.from(token, 'hex')).update(`rased-bridge/${role}/${first}/${second}`).digest()
}

export function createHello(): BridgeHello {
  return { type: 'bridge-hello', v: 2, nonce: randomNonce() }
}

export function answerChallenge(token: string, hello: unknown): { hostNonce: string; challenge: BridgeChallenge } | null {
  if (!hex32(token) || !frame(hello, 'bridge-hello', ['v', 'nonce']) || hello.v !== 2 || !hex32(hello.nonce)) return null
  const nonce = randomNonce()
  return {
    hostNonce: hello.nonce,
    challenge: { type: 'bridge-challenge', proof: hmac(token, 'server', hello.nonce, nonce).toString('hex'), nonce }
  }
}

export function verifyChallenge(token: string, hostNonce: string, challenge: unknown): challenge is BridgeChallenge {
  if (!hex32(token) || !hex32(hostNonce) || !frame(challenge, 'bridge-challenge', ['proof', 'nonce']) || !hex32(challenge.proof) || !hex32(challenge.nonce)) return false
  return timingSafeEqual(Buffer.from(challenge.proof, 'hex'), hmac(token, 'server', hostNonce, challenge.nonce))
}

export function createProof(token: string, hostNonce: string, challenge: unknown): BridgeProof | null {
  if (!verifyChallenge(token, hostNonce, challenge)) return null
  return { type: 'bridge-proof', proof: hmac(token, 'client', challenge.nonce, hostNonce).toString('hex') }
}

export function verifyProof(token: string, hostNonce: string, brokerNonce: string, proof: unknown): boolean {
  if (!hex32(token) || !hex32(hostNonce) || !hex32(brokerNonce) || !frame(proof, 'bridge-proof', ['proof']) || !hex32(proof.proof)) return false
  return timingSafeEqual(Buffer.from(proof.proof, 'hex'), hmac(token, 'client', brokerNonce, hostNonce))
}
