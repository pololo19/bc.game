/** Shared withdraw wallet-connect challenge helpers (client + server). */

import type { WalletFamily } from '@/lib/deposit-chains'

const CHALLENGE_PREFIX = 'Bonenza withdraw'
const MAX_AGE_MS = 10 * 60 * 1000

export function buildWithdrawChallenge(input: {
  amount: string
  currency: string
  address: string
  family: WalletFamily
  at?: number
}): string {
  const at = input.at ?? Date.now()
  return `${CHALLENGE_PREFIX} ${input.amount} ${input.currency} on ${input.family} to ${input.address} at ${at}`
}

export function parseWithdrawChallenge(message: string): {
  amount: string
  currency: string
  family: WalletFamily
  address: string
  at: number
} | null {
  const match = message.match(
    /^Bonenza withdraw (\d+(?:\.\d+)?) ([A-Z0-9]+) on (evm|tron) to ([^\s]+) at (\d+)$/,
  )
  if (!match) return null
  const at = Number(match[5])
  if (!Number.isFinite(at)) return null
  return {
    amount: match[1]!,
    currency: match[2]!,
    family: match[3] as WalletFamily,
    address: match[4]!,
    at,
  }
}

export function assertWithdrawProof(input: {
  message: string
  signature: string
  amount: string
  currency: string
  address: string
  family: WalletFamily
}): { ok: true } | { ok: false; error: string } {
  const parsed = parseWithdrawChallenge(input.message)
  if (!parsed) return { ok: false, error: 'Invalid wallet verification message' }

  if (Date.now() - parsed.at > MAX_AGE_MS) {
    return { ok: false, error: 'Wallet verification expired — reconnect and sign again' }
  }
  if (parsed.at > Date.now() + 60_000) {
    return { ok: false, error: 'Wallet verification timestamp is invalid' }
  }
  if (parsed.amount !== input.amount.trim()) {
    return { ok: false, error: 'Signed amount does not match withdrawal' }
  }
  if (parsed.currency !== input.currency) {
    return { ok: false, error: 'Signed currency does not match withdrawal' }
  }
  if (parsed.family !== input.family) {
    return { ok: false, error: 'Signed network does not match withdrawal' }
  }
  if (parsed.address.toLowerCase() !== input.address.toLowerCase()) {
    return { ok: false, error: 'Signed address does not match connected wallet' }
  }
  if (!input.signature || input.signature.length < 16) {
    return { ok: false, error: 'Wallet signature required' }
  }
  return { ok: true }
}
