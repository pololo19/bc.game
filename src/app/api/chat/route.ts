import { z } from 'zod'
import { requireUser } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { publish, subscribe, sseFrame } from '@/lib/events'
import { json, fail } from '@/lib/api'
import { tierFor } from '@/lib/vip'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(req: Request) {
  const room = new URL(req.url).searchParams.get('room') ?? 'en'

  const history = await prisma.chatMessage.findMany({
    where: { room },
    orderBy: { createdAt: 'desc' },
    take: 40,
    include: { user: { select: { id: true, username: true, avatar: true, wagered: true } } },
  })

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

      send(
        'init',
        history.reverse().map((m) => ({
          id: m.id,
          userId: m.user.id,
          username: m.user.username,
          avatar: m.user.avatar,
          level: tierFor(m.user.wagered).level,
          body: m.body,
          at: m.createdAt.getTime(),
        })),
      )

      unsubscribe = subscribe('chat', (data) => {
        if ((data as { room?: string }).room === room) send('message', data)
      })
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

const schema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(240, 'Message is too long'),
  room: z.string().default('en'),
})

const RATE_LIMIT_MS = 1500
const lastMessageAt = new Map<string, number>()

export async function POST(req: Request) {
  try {
    const user = await requireUser()
    const { body, room } = schema.parse(await req.json())

    const previous = lastMessageAt.get(user.id) ?? 0
    if (Date.now() - previous < RATE_LIMIT_MS) {
      return json({ error: 'Slow down a moment' }, { status: 429 })
    }
    lastMessageAt.set(user.id, Date.now())

    const message = await prisma.chatMessage.create({
      data: { userId: user.id, room, body },
    })

    publish('chat', {
      id: message.id,
      room,
      userId: user.id,
      username: user.username,
      avatar: user.avatar,
      level: tierFor(user.wagered).level,
      body: message.body,
      at: message.createdAt.getTime(),
    })

    return json({ ok: true, id: message.id })
  } catch (error) {
    return fail(error)
  }
}
