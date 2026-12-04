import 'server-only'
import type { Prisma } from '@prisma/client'
import { prisma } from './db'
import { CURRENCIES, isCurrency, toUsdMinor } from './currencies'

export class InsufficientFunds extends Error {
  status = 400
  constructor(public currency: string) {
    super(`Insufficient ${currency} balance`)
  }
}

export class InvalidAmount extends Error {
  status = 400
}

type Tx = Prisma.TransactionClient

export type LedgerType =
  | 'wager'
  | 'payout'
  | 'deposit'
  | 'withdrawal'
  | 'faucet'
  | 'rakeback'
  | 'bonus'
  | 'swap'

/**
 * Debit a balance. The `amount: { gte }` guard makes the check-and-decrement a
 * single atomic statement, so two concurrent bets can never both pass a balance
 * check that only one of them could afford.
 */
export async function debit(
  tx: Tx,
  userId: string,
  currency: string,
  amount: bigint,
  type: LedgerType,
  refId?: string,
): Promise<bigint> {
  assertAmount(amount)
  const updated = await tx.balance.updateMany({
    where: { userId, currency, amount: { gte: amount } },
    data: { amount: { decrement: amount } },
  })
  if (updated.count === 0) throw new InsufficientFunds(currency)

  const balance = await tx.balance.findUniqueOrThrow({
    where: { userId_currency: { userId, currency } },
    select: { amount: true },
  })
  await tx.transaction.create({
    data: { userId, currency, amount: -amount, type, refId, balanceAfter: balance.amount },
  })
  return balance.amount
}

/** Credit a balance, creating the row if this currency has never been used. */
export async function credit(
  tx: Tx,
  userId: string,
  currency: string,
  amount: bigint,
  type: LedgerType,
  refId?: string,
): Promise<bigint> {
  assertAmount(amount)
  const balance = await tx.balance.upsert({
    where: { userId_currency: { userId, currency } },
    create: { userId, currency, amount },
    update: { amount: { increment: amount } },
    select: { amount: true },
  })
  await tx.transaction.create({
    data: { userId, currency, amount, type, refId, balanceAfter: balance.amount },
  })
  return balance.amount
}

/** Record turnover against the user's lifetime wager, normalised to USD. */
export async function trackWager(tx: Tx, userId: string, currency: string, amount: bigint) {
  await tx.user.update({
    where: { id: userId },
    data: { wagered: { increment: toUsdMinor(amount, currency) } },
  })
}

export async function getBalances(userId: string): Promise<Record<string, bigint>> {
  const rows = await prisma.balance.findMany({ where: { userId }, select: { currency: true, amount: true } })
  const map: Record<string, bigint> = {}
  for (const c of CURRENCIES) map[c.code] = 0n
  for (const row of rows) map[row.currency] = row.amount
  return map
}

export async function getBalance(userId: string, currency: string): Promise<bigint> {
  const row = await prisma.balance.findUnique({
    where: { userId_currency: { userId, currency } },
    select: { amount: true },
  })
  return row?.amount ?? 0n
}

export function assertCurrency(code: string): string {
  if (!isCurrency(code)) throw new InvalidAmount(`Unsupported currency: ${code}`)
  return code
}

function assertAmount(amount: bigint) {
  if (amount <= 0n) throw new InvalidAmount('Amount must be positive')
}

export { prisma }
