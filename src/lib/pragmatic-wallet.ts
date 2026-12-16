import 'server-only'
import { createHash } from 'crypto'
import { prisma } from './db'
import { credit, debit, getBalance, trackWager } from './wallet'
import { fromMinor, isCurrency, toMinor, DEFAULT_CURRENCY } from './currencies'
import { publish } from './events'

export interface PragmaticSession {
  token: string
  userId: string
  username: string
  currency: string
  gameSymbol: string
  createdAt: number
}

const g = globalThis as unknown as {
  __pragmaticSessions?: Map<string, PragmaticSession>
  __pragmaticProcessedRefs?: Map<string, { transactionId: string; cash: number }>
}

const sessions = g.__pragmaticSessions ?? (g.__pragmaticSessions = new Map())
const processedRefs = g.__pragmaticProcessedRefs ?? (g.__pragmaticProcessedRefs = new Map())

export function createPragmaticSession(params: {
  userId: string
  username: string
  currency: string
  gameSymbol: string
}): PragmaticSession {
  const token = createHash('sha256')
    .update(`${params.userId}:${params.gameSymbol}:${Date.now()}:${Math.random()}`)
    .digest('hex')
  const session: PragmaticSession = {
    token,
    userId: params.userId,
    username: params.username,
    currency: isCurrency(params.currency) ? params.currency : DEFAULT_CURRENCY,
    gameSymbol: params.gameSymbol,
    createdAt: Date.now(),
  }
  sessions.set(token, session)
  return session
}

export function getPragmaticSession(token: string): PragmaticSession | undefined {
  return sessions.get(token)
}

/**
 * Pragmatic Play Seamless Wallet MD5 signature verification.
 * Parameters (excluding `hash`) are sorted alphabetically, joined as `k=v&...`,
 * concatenated with `PRAGMATIC_SECRET_KEY`, and MD5-hashed.
 */
export function verifyPragmaticHash(params: Record<string, string>): boolean {
  const secret = process.env.PRAGMATIC_SECRET_KEY
  if (!secret) return true // Allow local testing when secret is not configured
  const provided = params.hash
  if (!provided) return false

  const payload =
    Object.keys(params)
      .filter((k) => k !== 'hash' && params[k] !== undefined && params[k] !== '')
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&') + secret

  const expected = createHash('md5').update(payload).digest('hex')
  return expected.toLowerCase() === provided.toLowerCase()
}

export async function getCashFloat(userId: string, currency: string): Promise<number> {
  const minor = await getBalance(userId, currency)
  return Number(fromMinor(minor, currency))
}

export async function processPragmaticBet(params: {
  userId: string
  currency: string
  amount: string
  reference: string
  roundId?: string
  gameId?: string
}) {
  const cached = processedRefs.get(`bet:${params.reference}`)
  if (cached) return { ...cached, error: 0, description: 'Success' }

  const amountMinor = toMinor(params.amount)
  if (amountMinor < 0n) {
    return { error: 7, description: 'Invalid bet amount' }
  }

  try {
    const balanceAfter = await prisma.$transaction(async (tx) => {
      const bal = await debit(tx, params.userId, params.currency, amountMinor, 'wager', params.reference)
      await trackWager(tx, params.userId, params.currency, amountMinor)
      return bal
    })

    const cash = Number(fromMinor(balanceAfter, params.currency))
    const result = { transactionId: params.reference, cash }
    processedRefs.set(`bet:${params.reference}`, result)

    publish('balance', {
      userId: params.userId,
      currency: params.currency,
      balance: fromMinor(balanceAfter, params.currency),
    })

    return { ...result, currency: params.currency, bonus: 0, error: 0, description: 'Success' }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Insufficient funds'
    return { error: 1, description: message }
  }
}

export async function processPragmaticResult(params: {
  userId: string
  currency: string
  amount: string
  reference: string
  roundId?: string
  gameId?: string
}) {
  const cached = processedRefs.get(`result:${params.reference}`)
  if (cached) return { ...cached, error: 0, description: 'Success' }

  const amountMinor = toMinor(params.amount)
  const balanceAfter = await prisma.$transaction(async (tx) => {
    if (amountMinor > 0n) {
      return credit(tx, params.userId, params.currency, amountMinor, 'payout', params.reference)
    }
    return getBalance(params.userId, params.currency)
  })

  const cash = Number(fromMinor(balanceAfter, params.currency))
  const result = { transactionId: params.reference, cash }
  processedRefs.set(`result:${params.reference}`, result)

  publish('balance', {
    userId: params.userId,
    currency: params.currency,
    balance: fromMinor(balanceAfter, params.currency),
  })

  return { ...result, currency: params.currency, bonus: 0, error: 0, description: 'Success' }
}

export async function processPragmaticRefund(params: {
  userId: string
  currency: string
  amount: string
  reference: string
}) {
  const cached = processedRefs.get(`refund:${params.reference}`)
  if (cached) return { ...cached, error: 0, description: 'Success' }

  const amountMinor = toMinor(params.amount)
  const balanceAfter = await prisma.$transaction(async (tx) => {
    if (amountMinor > 0n) {
      return credit(tx, params.userId, params.currency, amountMinor, 'payout', `refund:${params.reference}`)
    }
    return getBalance(params.userId, params.currency)
  })

  const cash = Number(fromMinor(balanceAfter, params.currency))
  const result = { transactionId: `refund:${params.reference}`, cash }
  processedRefs.set(`refund:${params.reference}`, result)

  publish('balance', {
    userId: params.userId,
    currency: params.currency,
    balance: fromMinor(balanceAfter, params.currency),
  })

  return { ...result, error: 0, description: 'Success' }
}
