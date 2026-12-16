import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { debit, InsufficientFunds } from '@/lib/wallet'
import { UNIT, fromMinor, getCurrency, isCurrency, toMinor } from '@/lib/currencies'
import { isDepositCurrency, type WalletFamily } from '@/lib/deposit-chains'
import { assertWithdrawProof } from '@/lib/withdraw-verify'
import { json, fail } from '@/lib/api'

const schema = z.object({
  currency: z.string(),
  amount: z.union([z.string(), z.number()]),
  family: z.enum(['evm', 'tron']),
  address: z.string().trim().min(6).max(128),
  message: z.string().min(20).max(512),
  signature: z.string().min(16).max(512),
})

/**
 * Demo withdrawal — requires wallet-connect ownership proof (signed challenge)
 * before debiting the play-money balance. Production would also verify the
 * signature on-chain / via ecrecover and enqueue an outbound transfer.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    const family = body.family as WalletFamily
    const amount = String(body.amount).trim()

    if (!isCurrency(body.currency) || !isDepositCurrency(family, body.currency)) {
      return json({ error: 'Unsupported withdraw asset for this network' }, { status: 400 })
    }

    const proof = assertWithdrawProof({
      message: body.message,
      signature: body.signature,
      amount,
      currency: body.currency,
      address: body.address,
      family,
    })
    if (!proof.ok) return json({ error: proof.error }, { status: 400 })

    let minor: bigint
    try {
      minor = toMinor(amount)
    } catch {
      return json({ error: 'Invalid amount' }, { status: 400 })
    }
    if (minor <= 0n) return json({ error: 'Enter a withdrawal amount greater than zero' }, { status: 400 })
    if (minor > 1_000_000n * UNIT) return json({ error: 'Amount too large' }, { status: 400 })

    // Users must deposit at least $50 before withdrawing the $1,000 signup bonus.
    const deposits = await prisma.transaction.findMany({
      where: { userId: user.id, type: 'deposit' },
      select: { amount: true, currency: true },
    })
    const depositedUsd = deposits.reduce((sum, row) => {
      if (!isCurrency(row.currency)) return sum
      return sum + Number.parseFloat(fromMinor(row.amount, row.currency)) * getCurrency(row.currency).usdRate
    }, 0)
    if (depositedUsd < 50) {
      const needed = Math.max(0, 50 - depositedUsd).toFixed(2)
      return json(
        {
          error: `Deposit at least $50.00 to withdraw your $1,000 signup bonus ($${needed} remaining).`,
        },
        { status: 403 },
      )
    }

    const refId = `wd:${family}:${body.address.toLowerCase()}:${body.signature.slice(0, 48).toLowerCase()}`
    const existing = await prisma.transaction.findFirst({
      where: { refId },
      select: { id: true },
    })
    if (existing) return json({ error: 'This withdrawal signature was already used' }, { status: 409 })

    try {
      const balance = await prisma.$transaction((tx) =>
        debit(tx, user.id, body.currency, minor, 'withdrawal', refId),
      )
      return json({
        currency: body.currency,
        withdrawn: fromMinor(minor, body.currency),
        balance: fromMinor(balance, body.currency),
        address: body.address,
        family,
        verified: true,
      })
    } catch (error) {
      if (error instanceof InsufficientFunds) {
        return json({ error: error.message }, { status: 400 })
      }
      throw error
    }
  } catch (error) {
    return fail(error)
  }
}
