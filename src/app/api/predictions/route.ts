import { predictionEngine } from '@/lib/prediction-engine'
import { sseFrame } from '@/lib/events'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * Live prediction rounds, one entry per asset. The engine boots on the first
 * subscriber, same as crash.
 *
 * State is streamed straight from the engine rather than through `lib/events`:
 * its channel union is shared with the bet feed and chat, and prediction state
 * only ever has this one publisher and these subscribers. Winning bets still go
 * out on the global 'bets' channel from the engine itself.
 */
export async function GET(req: Request) {
  await predictionEngine.ensureRunning()

  const encoder = new TextEncoder()
  let unsubscribe: (() => void) | undefined
  let heartbeat: ReturnType<typeof setInterval> | undefined

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(encoder.encode(sseFrame(event, data)))
        } catch {
          /* closed */
        }
      }

      send('state', predictionEngine.getState())

      unsubscribe = predictionEngine.subscribe((data) => send('state', data))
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
