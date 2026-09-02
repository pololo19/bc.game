import { subscribe, recent, sseFrame } from '@/lib/events'
import { prisma } from '@/lib/db'
import { fromMinor } from '@/lib/currencies'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Live bet ticker as Server-Sent Events. */
export async function GET(req: Request) {
  // Backfill from the database so a fresh page load is never staring at nothing.
  const seedRows = await prisma.bet.findMany({
    orderBy: { createdAt: 'desc' },
    take: 20,
    include: { user: { select: { username: true } } },
  })
  const backfill = seedRows.reverse().map((b) => ({
    id: b.id,
    username: b.user.username,
    game: b.game,
    currency: b.currency,
    wager: fromMinor(b.wager, b.currency),
    multiplier: b.multiplier,
    payout: fromMinor(b.payout, b.currency),
    profit: fromMinor(b.profit, b.currency),
    won: b.won,
    at: b.createdAt.getTime(),
  }))

  const encoder = new TextEncoder()
  let unsubscribe: (() => void) | undefined
  let heartbeat: ReturnType<typeof setInterval> | undefined

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(sseFrame(event, data)))
        } catch {
          // Client hung up mid-write; cancel() will clean up.
        }
      }

      send('init', backfill)
      for (const item of recent('bets')) send('bet', item)

      unsubscribe = subscribe('bets', (data) => send('bet', data))
      // Comment frames keep proxies from timing the connection out.
      heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'))
        } catch {
          /* closed */
        }
      }, 25000)

      req.signal.addEventListener('abort', () => {
        unsubscribe?.()
        if (heartbeat) clearInterval(heartbeat)
        try {
          controller.close()
        } catch {
          /* already closed */
        }
      })
    },
    cancel() {
      unsubscribe?.()
      if (heartbeat) clearInterval(heartbeat)
    },
  })

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  })
}
