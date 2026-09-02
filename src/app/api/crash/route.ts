import { crashEngine } from '@/lib/crash-engine'
import { subscribe, sseFrame } from '@/lib/events'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Live crash round state. The engine boots on the first subscriber. */
export async function GET(req: Request) {
  await crashEngine.ensureRunning()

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

      const initial = crashEngine.getState()
      if (initial) send('state', initial)

      unsubscribe = subscribe('crash', (data) => send('state', data))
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
