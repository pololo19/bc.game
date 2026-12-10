import { z } from 'zod'
import { crashEngine } from '@/lib/crash-engine'
import { prisma } from '@/lib/db'
import { randomCurrencyCode, stakeFromUsd, toMinor } from '@/lib/currencies'
import { TRENBALL_PICKS, type TrenballPick } from '@/lib/games/trenball'
import { json, fail } from '@/lib/api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const schema = z.object({
  count: z.number().int().min(1).max(120).default(56),
  /** Optional explicit seats — otherwise pull random @bot.local profiles. */
  seats: z
    .array(
      z.object({
        userId: z.string().min(1),
        username: z.string().min(1),
        currency: z.string().default('USDT'),
        wager: z.string(),
        autoCashout: z.number().min(1.01).nullable().optional(),
      }),
    )
    .optional(),
})

function randomStake(): string {
  const roll = Math.random()
  let amount: number
  if (roll < 0.35) {
    amount = 0.2 + Math.random() * 4.8 // $0.20 – $5.00
  } else if (roll < 0.7) {
    amount = 5 + Math.random() * 25 // $5.00 – $30.00
  } else if (roll < 0.9) {
    amount = 30 + Math.random() * 90 // $30.00 – $120.00
  } else {
    amount = 120 + Math.random() * 380 // $120.00 – $500.00 (whales)
  }
  return (Math.round(amount * 20) / 20).toFixed(2)
}

function randomCashout(): number | null {
  const roll = Math.random()
  if (roll < 0.08) return null
  if (roll < 0.45) return Number((1.15 + Math.random() * 0.85).toFixed(2)) // 1.15x – 2.00x
  if (roll < 0.75) return Number((2.0 + Math.random() * 3.0).toFixed(2)) // 2.00x – 5.00x
  if (roll < 0.92) return Number((5.0 + Math.random() * 10.0).toFixed(2)) // 5.00x – 15.00x
  return Number((15.0 + Math.random() * 35.0).toFixed(2)) // 15.00x – 50.00x
}

function randomTrenballPick(): TrenballPick {
  const roll = Math.random()
  if (roll < 0.42) return 'red'
  if (roll < 0.84) return 'green'
  if (roll < 0.96) return 'moon'
  return 'crash'
}

/**
 * Demo crowd fill — seats 50+ bot profiles into the open crash round in one call
 * so Aiven latency does not close the window after ~10 HTTP bets.
 */
export async function POST(req: Request) {
  try {
    const secret = process.env.BOT_SIM_SECRET
    if (secret) {
      const header = req.headers.get('x-bot-sim-secret')
      if (header !== secret) return json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = schema.parse(await req.json().catch(() => ({})))

    let seats = body.seats?.map((s) => ({
      userId: s.userId,
      username: s.username,
      currency: s.currency,
      wager: toMinor(s.wager),
      autoCashout: s.autoCashout ?? null,
    }))

    let trenballSeats: Array<{
      userId: string
      username: string
      currency: string
      wager: bigint
      pick: TrenballPick
    }> = []

    if (!seats || seats.length === 0) {
      const bots = await prisma.user.findMany({
        where: { email: { endsWith: '@bot.local' } },
        select: { id: true, username: true },
        take: Math.max(body.count * 4, 240),
        orderBy: { createdAt: 'asc' },
      })
      // Shuffle then take `count` for classic + `count` for Trenball.
      for (let i = bots.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[bots[i], bots[j]] = [bots[j], bots[i]]
      }
      seats = bots.slice(0, body.count).map((bot) => {
        const currency = randomCurrencyCode()
        return {
          userId: bot.id,
          username: bot.username,
          currency,
          wager: toMinor(stakeFromUsd(Number(randomStake()), currency)),
          autoCashout: randomCashout(),
        }
      })
      // One Trenball pick per seat. Cycle the pool so a short bot list still
      // fills the board, and rotate the pick so bear and bull both get names.
      // The same profile can sit on Classic and Trenball; those are different rows.
      const usedTrenball = new Set<string>()
      let cursor = 0
      while (trenballSeats.length < body.count && cursor < bots.length * TRENBALL_PICKS.length) {
        const bot = bots[cursor % bots.length]
        const pick = randomTrenballPick()
        const key = `${bot.id}:${pick}`
        cursor++
        if (usedTrenball.has(key)) continue
        usedTrenball.add(key)
        const currency = randomCurrencyCode()
        trenballSeats.push({
          userId: bot.id,
          username: bot.username,
          currency,
          wager: toMinor(stakeFromUsd(Number(randomStake()), currency)),
          pick,
        })
      }
    }

    const result = await crashEngine.placeCrowd(seats, trenballSeats)
    return json(result)
  } catch (error) {
    return fail(error)
  }
}
