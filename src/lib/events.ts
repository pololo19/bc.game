/**
 * In-process pub/sub backing the SSE endpoints (live bet feed, chat, crash state).
 *
 * This is deliberately simple: it works for a single Node process, which is what
 * `next dev` and a single-container deploy give you. Running more than one
 * instance means swapping the two functions below for a Redis pub/sub client (or
 * Postgres LISTEN/NOTIFY) — nothing else in the app touches the transport.
 */

export type EventChannel = 'bets' | 'chat' | 'crash' | 'balance'

type Listener = (data: unknown) => void

/**
 * Pinned to globalThis, not module scope. Publishers (the crash engine, bet
 * settlement) and subscribers (the SSE routes) live in different modules, and a
 * module-scoped registry gets replaced under HMR — leaving the engine publishing
 * into a map nobody is listening to. This has to be one registry per *process*.
 */
interface Registry {
  listeners: Map<EventChannel, Set<Listener>>
  history: Map<EventChannel, unknown[]>
}

const globalForEvents = globalThis as unknown as { bcEvents?: Registry }

const registry: Registry = (globalForEvents.bcEvents ??= {
  listeners: new Map(),
  history: new Map(),
})

const { listeners, history } = registry
const HISTORY_LIMIT = 30

export function publish(channel: EventChannel, data: unknown) {
  const buffer = history.get(channel) ?? []
  buffer.push(data)
  if (buffer.length > HISTORY_LIMIT) buffer.shift()
  history.set(channel, buffer)

  for (const listener of listeners.get(channel) ?? []) {
    try {
      listener(data)
    } catch {
      // A broken client stream must not take down the publisher.
    }
  }
}

export function subscribe(channel: EventChannel, listener: Listener): () => void {
  const set = listeners.get(channel) ?? new Set<Listener>()
  set.add(listener)
  listeners.set(channel, set)
  return () => {
    set.delete(listener)
  }
}

export function recent(channel: EventChannel): unknown[] {
  return history.get(channel) ?? []
}

/** Format one SSE frame. */
export function sseFrame(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
}
