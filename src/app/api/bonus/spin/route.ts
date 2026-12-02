import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { credit } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import {
  formatSpinPrize,
  nextUtcMidnight,
  pickSpinPrize,
  publicPrizeList,
  SPIN_CURRENCY,
  spinPrizeMinor,
  utcDayKey,
} from '@/lib/daily-spin'
import { json, fail } from '@/lib/api'

export async function GET() {
  try {
    const user = await requireUser()
    const dayKey = utcDayKey()
    const today = await prisma.dailySpin.findUnique({
      where: { userId_dayKey: { userId: user.id, dayKey } },
    })

    const recent = await prisma.dailySpin.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 7,
    })

    return json({
      available: !today,
      dayKey,
      nextAt: nextUtcMidnight().toISOString(),
      prizes: publicPrizeList(),
      currency: SPIN_CURRENCY,
      today: today
        ? {
            prizeIndex: today.prizeIndex,
            amount: fromMinor(today.amount, today.currency),
            currency: today.currency,
            createdAt: today.createdAt.toISOString(),
          }
        : null,
      history: recent.map((row) => ({
        id: row.id,
        prizeIndex: row.prizeIndex,
        amount: fromMinor(row.amount, row.currency),
        currency: row.currency,
        dayKey: row.dayKey,
        createdAt: row.createdAt.toISOString(),
      })),
    })
  } catch (error) {
    return fail(error)
  }
}

export async function POST() {
  try {
    const user = await requireUser()
    const dayKey = utcDayKey()

    const existing = await prisma.dailySpin.findUnique({
      where: { userId_dayKey: { userId: user.id, dayKey } },
    })
    if (existing) {
      return json(
        {
          error: 'Daily spin already used — come back tomorrow',
          nextAt: nextUtcMidnight().toISOString(),
          today: {
            prizeIndex: existing.prizeIndex,
            amount: fromMinor(existing.amount, existing.currency),
            currency: existing.currency,
          },
        },
        { status: 429 },
      )
    }

    const prize = pickSpinPrize()
    const amount = spinPrizeMinor(prize.units)

    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.dailySpin.create({
        data: {
          userId: user.id,
          dayKey,
          prizeIndex: prize.index,
          currency: SPIN_CURRENCY,
          amount,
        },
      })
      const balance = await credit(tx, user.id, SPIN_CURRENCY, amount, 'bonus', `daily-spin:${dayKey}`)
      return { claim, balance }
    })

    return json({
      prizeIndex: prize.index,
      label: prize.label,
      amount: formatSpinPrize(prize.units),
      currency: SPIN_CURRENCY,
      balance: fromMinor(result.balance, SPIN_CURRENCY),
      nextAt: nextUtcMidnight().toISOString(),
      dayKey,
    })
  } catch (error) {
    // Unique race: another concurrent claim won.
    if (
      typeof error === 'object' &&
      error &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    ) {
      return json({ error: 'Daily spin already used — come back tomorrow' }, { status: 429 })
    }
    return fail(error)
  }
}
