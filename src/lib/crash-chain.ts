import 'server-only'
import { createHash } from 'crypto'
import { crashPointFromHashHex } from './games/crash'

/**
 * Rounds run off a pre-committed hash chain: a terminal seed is hashed N times,
 * and rounds are played in reverse order of generation, so every round's seed
 * hashes to the *previous* round's seed —
 *
 *     sha256(seed[i]) === seed[i - 1]
 *
 * A player can walk the whole history back to the published terminal hash and
 * confirm the operator could not have reordered, inserted or skipped a round
 * after the fact. The chain is fixed before the first bet is ever placed.
 */
export function buildCrashChain(length: number, terminalSeed?: string): string[] {
  const seed = terminalSeed ?? createHash('sha256').update(String(Math.random()) + Date.now()).digest('hex')
  const chain: string[] = [seed]
  for (let i = 1; i < length; i++) {
    chain.push(createHash('sha256').update(chain[i - 1]).digest('hex'))
  }
  // Reverse so index 0 is played first and each entry hashes to its predecessor.
  return chain.reverse()
}

export function hashSeed(serverSeed: string): string {
  return createHash('sha256').update(serverSeed).digest('hex')
}

export function crashPointFromSeed(serverSeed: string): number {
  return crashPointFromHashHex(hashSeed(serverSeed))
}
