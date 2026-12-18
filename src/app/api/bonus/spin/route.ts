import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { credit } from '@/lib/wallet'
import { fromMinor } from '@/lib/currencies'
import {
  dailySpinLimit,
  formatSpinPrize,
  nextUtcMidnight,
  pickSpinPrize,
  publicPrizeList,
  SPIN_CURRENCY,
  spinPrizeMinor,
  spinSlotKey,
  spinsUsedTodayFilter,
  utcDayKey,
} from '@/lib/daily-spin'
import { isXmas } from '@/lib/xmas'
import { json, fail } from '@/lib/api'

export async function GET() {
  try {
    const user = await requireUser()
    const dayKey = utcDayKey()
    const limit = dailySpinLimit()
    const usedToday = await prisma.dailySpin.count({
      where: { userId: user.id, ...spinsUsedTodayFilter(dayKey) },
    })
    const remaining = Math.max(0, limit - usedToday)
    const latest = await prisma.dailySpin.findFirst({
      where: { userId: user.id, ...spinsUsedTodayFilter(dayKey) },
      orderBy: { createdAt: 'desc' },
    })

    const recent = await prisma.dailySpin.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 7,
    })

    return json({
      available: remaining > 0,
      remaining,
      limit,
      xmas: isXmas(),
      dayKey,
      nextAt: nextUtcMidnight().toISOString(),
      prizes: publicPrizeList(),
      currency: SPIN_CURRENCY,
      today: latest
        ? {
            prizeIndex: latest.prizeIndex,
            amount: fromMinor(latest.amount, latest.currency),
            currency: latest.currency,
            createdAt: latest.createdAt.toISOString(),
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
    const limit = dailySpinLimit()
    const usedToday = await prisma.dailySpin.count({
      where: { userId: user.id, ...spinsUsedTodayFilter(dayKey) },
    })
    if (usedToday >= limit) {
      const existing = await prisma.dailySpin.findFirst({
        where: { userId: user.id, ...spinsUsedTodayFilter(dayKey) },
        orderBy: { createdAt: 'desc' },
      })
      return json(
        {
          error: limit > 1 ? 'No Christmas spins left today — come back tomorrow' : 'Daily spin already used — come back tomorrow',
          remaining: 0,
          limit,
          nextAt: nextUtcMidnight().toISOString(),
          today: existing
            ? {
                prizeIndex: existing.prizeIndex,
                amount: fromMinor(existing.amount, existing.currency),
                currency: existing.currency,
              }
            : null,
        },
        { status: 429 },
      )
    }

    const prize = pickSpinPrize()
    const amount = spinPrizeMinor(prize.units)
    const slotKey = spinSlotKey(dayKey, usedToday + 1)

    const result = await prisma.$transaction(async (tx) => {
      const claim = await tx.dailySpin.create({
        data: {
          userId: user.id,
          dayKey: slotKey,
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
      remaining: Math.max(0, limit - usedToday - 1),
      limit,
      xmas: isXmas(),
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
