import { createHash, createHmac, randomBytes } from 'crypto'
import { shuffleFromFloats } from './games/shuffle'
import { HOUSE_EDGE } from './constants'

/**
 * Provably-fair RNG, HMAC-SHA256 construction (the scheme BC.Game / Stake use).
 *
 * Commitment flow:
 *   1. Server generates a 32-byte `serverSeed` and publishes `sha256(serverSeed)`.
 *   2. Player supplies (and may change at any time) a `clientSeed`.
 *   3. Every bet consumes one `nonce`, incrementing monotonically.
 *   4. When the player rotates seeds the old `serverSeed` is revealed, so every
 *      historical bet made under it can be recomputed and checked.
 *
 * Because the server commits to its seed *before* seeing the client seed, and the
 * client seed is chosen *after* the commitment, neither side can steer an outcome.
 */

export { HOUSE_EDGE }

export function generateServerSeed(): string {
  return randomBytes(32).toString('hex')
}

export function generateClientSeed(): string {
  return randomBytes(10).toString('hex')
}

export function hashServerSeed(serverSeed: string): string {
  return createHash('sha256').update(serverSeed).digest('hex')
}

function hmacDigest(serverSeed: string, clientSeed: string, nonce: number, cursor: number): Buffer {
  return createHmac('sha256', serverSeed).update(`${clientSeed}:${nonce}:${cursor}`).digest()
}

/**
 * Infinite little-endian byte stream for one (seed, clientSeed, nonce) triple.
 * Each HMAC round yields 32 bytes; the cursor advances when they run out, so a
 * game may draw as many numbers as it needs (Mines draws up to 24, Keno 10).
 */
function* byteStream(serverSeed: string, clientSeed: string, nonce: number): Generator<number> {
  let cursor = 0
  for (;;) {
    const digest = hmacDigest(serverSeed, clientSeed, nonce, cursor)
    for (let i = 0; i < digest.length; i++) yield digest[i]
    cursor++
  }
}

/**
 * Draw `count` uniform floats in [0, 1). Each float consumes 4 bytes, combined as
 * b0/256 + b1/256^2 + b2/256^3 + b3/256^4 — this preserves the full entropy of the
 * bytes rather than truncating to a 32-bit int.
 */
export function floats(serverSeed: string, clientSeed: string, nonce: number, count: number): number[] {
  const stream = byteStream(serverSeed, clientSeed, nonce)
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    let value = 0
    for (let j = 0; j < 4; j++) {
      value += (stream.next().value as number) / 256 ** (j + 1)
    }
    out.push(value)
  }
  return out
}

/** Single uniform float in [0, 1) — the common case. */
export function float(serverSeed: string, clientSeed: string, nonce: number): number {
  return floats(serverSeed, clientSeed, nonce, 1)[0]
}

/** Fisher-Yates draw of `take` distinct indices from `size`. Used by Mines. */
export function shuffleIndices(
  serverSeed: string,
  clientSeed: string,
  nonce: number,
  size: number,
  take: number,
): number[] {
  return shuffleFromFloats(floats(serverSeed, clientSeed, nonce, take), size, take)
}

/**
 * Verify a revealed server seed matches the hash the player was shown.
 * Exposed through /fairness so users can check it themselves.
 */
export function verifyCommitment(serverSeed: string, publishedHash: string): boolean {
  return hashServerSeed(serverSeed) === publishedHash
}
