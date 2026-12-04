import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { debit, credit, InsufficientFunds } from '@/lib/wallet'
import { fromMinor, getCurrency, isCurrency, toMinor, toUsdMinor } from '@/lib/currencies'
import { json, fail } from '@/lib/api'

const schema = z.object({
  from: z.string(),
  to: z.string(),
  amount: z.union([z.string(), z.number()]),
})

const RATE_SCALE = 1_000_000n

function convertByUsd(fromAmount: bigint, fromCode: string, toCode: string): bigint {
  const usdMinor = toUsdMinor(fromAmount, fromCode)
  const toRate = BigInt(Math.round(getCurrency(toCode).usdRate * 1e6))
  if (toRate <= 0n) throw new Error('Swap rate unavailable')
  // usdMinor is already amount*rate/1e6 in minor units of USD; invert for target.
  return (usdMinor * RATE_SCALE) / toRate
}

/** Instant USD-value swap between playable balances. Fee = 0. */
export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const body = schema.parse(await req.json())
    if (!isCurrency(body.from) || !isCurrency(body.to)) {
      return json({ error: 'Unsupported asset' }, { status: 400 })
    }
    if (body.from === body.to) {
      return json({ error: 'Choose two different assets' }, { status: 400 })
    }

    let fromAmount: bigint
    try {
      fromAmount = toMinor(String(body.amount).trim())
    } catch {
      return json({ error: 'Invalid amount' }, { status: 400 })
    }
    if (fromAmount <= 0n) {
      return json({ error: 'Enter an amount greater than zero' }, { status: 400 })
    }

    let toAmount: bigint
    try {
      toAmount = convertByUsd(fromAmount, body.from, body.to)
    } catch {
      return json({ error: 'Swap rate unavailable' }, { status: 400 })
    }
    if (toAmount <= 0n) {
      return json({ error: 'Amount too small after conversion' }, { status: 400 })
    }

    const refId = `swap:${user.id}:${body.from}:${body.to}:${Date.now()}`

    try {
      const result = await prisma.$transaction(async (tx) => {
        const fromBalance = await debit(
          tx,
          user.id,
          body.from,
          fromAmount,
          'swap',
          `${refId}:out`,
        )
        const toBalance = await credit(
          tx,
          user.id,
          body.to,
          toAmount,
          'swap',
          `${refId}:in`,
        )
        return { fromBalance, toBalance }
      })

      const fromRate = getCurrency(body.from).usdRate
      const toRate = getCurrency(body.to).usdRate

      return json({
        from: body.from,
        to: body.to,
        spent: fromMinor(fromAmount, body.from),
        received: fromMinor(toAmount, body.to),
        balances: {
          [body.from]: fromMinor(result.fromBalance, body.from),
          [body.to]: fromMinor(result.toBalance, body.to),
        },
        rate: fromRate / toRate,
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
