/**
 * Production-like live traffic: bot profiles chat + place bets in realtime
 * against the running Next app (same process pub/sub → SSE clients see it).
 *
 * Crash rounds are filled via POST /api/crash/crowd (50+ seats in one call)
 * so remote-DB latency cannot starve the player list.
 *
 * Prerequisites:
 *   1. npm run bots:seed
 *   2. npm run dev
 *   3. npm run bots:live
 *
 * Env:
 *   BASE_URL          default https://localhost:3000
 *   ACTIVE_BOTS       concurrent chat/instant actors (default 32)
 *   BOT_POOL          username index pool size (default 4200)
 *   CRASH_BOTS        seats per crash round (default 56)
 *   BOT_SIM_SECRET    optional shared secret for /api/crash/crowd
 */
import { getCurrency, randomCurrencyCode } from '../src/lib/currencies'
import {
  BOT_COUNT_DEFAULT,
  BOT_PASSWORD,
  botUsername,
  jitter,
  randomChatLine,
  randomStake,
  sleep,
} from './lib/bot-persona'

const BASE_URL = (process.env.BASE_URL ?? 'https://localhost:3000').replace(/\/$/, '')
const ACTIVE_BOTS = Math.max(8, Number.parseInt(process.env.ACTIVE_BOTS ?? '32', 10) || 32)
const BOT_POOL = Math.max(
  ACTIVE_BOTS,
  Number.parseInt(process.env.BOT_POOL ?? String(BOT_COUNT_DEFAULT), 10) || BOT_COUNT_DEFAULT,
)
const CHAT_EVERY_MS = Math.max(1600, Number.parseInt(process.env.CHAT_EVERY_MS ?? '3500', 10) || 3500)
const BET_EVERY_MS = Math.max(800, Number.parseInt(process.env.BET_EVERY_MS ?? '2200', 10) || 2200)
const CRASH_BOTS = Math.max(50, Number.parseInt(process.env.CRASH_BOTS ?? '56', 10) || 56)
const COOKIE = 'bc_session'
const BOT_SIM_SECRET = process.env.BOT_SIM_SECRET ?? ''

interface Bot {
  username: string
  cookie: string
}

function pickCookie(header: string | null): string | null {
  if (!header) return null
  const match = header.match(/(?:^|,)\s*bc_session=([^;]+)/i) ?? header.match(/bc_session=([^;]+)/i)
  return match ? `${COOKIE}=${match[1]}` : null
}

async function loginBot(username: string): Promise<Bot | null> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: username, password: BOT_PASSWORD }),
  })
  if (!res.ok) return null
  const raw =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie().join(',')
      : res.headers.get('set-cookie')
  const cookie = pickCookie(raw)
  if (!cookie) return null
  return { username, cookie }
}

async function api(bot: Bot, path: string, body?: unknown): Promise<{ ok: boolean; status: number; data: any }> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      'content-type': 'application/json',
      cookie: bot.cookie,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  let data: any = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  return { ok: res.ok, status: res.status, data }
}

function randomInstantBet() {
  const currency = randomCurrencyCode()
  const stake = (Number(randomStake()) / getCurrency(currency).usdRate).toFixed(
    getCurrency(currency).displayDecimals,
  )
  const roll = Math.random()
  if (roll < 0.35) {
    return {
      game: 'dice' as const,
      currency,
      wager: stake,
      target: 40 + Math.floor(Math.random() * 40),
      direction: Math.random() < 0.5 ? ('over' as const) : ('under' as const),
    }
  }
  if (roll < 0.6) {
    return {
      game: 'limbo' as const,
      currency,
      wager: stake,
      targetMultiplier: [1.5, 2, 3, 5, 10, 25, 50][Math.floor(Math.random() * 7)],
    }
  }
  if (roll < 0.8) {
    return {
      game: 'plinko' as const,
      currency,
      wager: stake,
      rows: ([8, 12, 16] as const)[Math.floor(Math.random() * 3)],
      risk: (['low', 'medium', 'high'] as const)[Math.floor(Math.random() * 3)],
    }
  }
  return {
    game: 'wheel' as const,
    currency,
    wager: stake,
    segments: ([10, 20, 30, 40, 50] as const)[Math.floor(Math.random() * 5)],
    risk: (['low', 'medium', 'high'] as const)[Math.floor(Math.random() * 3)],
  }
}

async function placeInstantBet(bot: Bot) {
  const res = await api(bot, '/api/bet', randomInstantBet())
  if (!res.ok && Math.random() < 0.05) {
    console.warn(`[bet] ${bot.username}: ${res.data?.error ?? res.status}`)
  }
  return res.ok
}

async function sendChat(bot: Bot) {
  const res = await api(bot, '/api/chat', { body: randomChatLine(), room: 'en' })
  if (!res.ok && res.status !== 429 && Math.random() < 0.08) {
    console.warn(`[chat] ${bot.username}: ${res.data?.error ?? res.status}`)
  }
  return res.ok
}

async function fillCrashCrowd(count: number) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (BOT_SIM_SECRET) headers['x-bot-sim-secret'] = BOT_SIM_SECRET
  const res = await fetch(`${BASE_URL}/api/crash/crowd`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ count }),
  })
  let data: any = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (!res.ok) {
    console.warn(`[crash-crowd] ${data?.error ?? res.status}`)
    return null
  }
  return data as { seated: number; skipped: number; roundId: string }
}

async function crashLoop(stop: { value: boolean }) {
  let filledRound = ''
  while (!stop.value) {
    try {
      const res = await fetch(`${BASE_URL}/api/crash/status`, {
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) {
        console.warn(`[crash-status] ${res.status}`)
        await sleep(2000)
        continue
      }
      const state = (await res.json()) as {
        phase?: string
        roundId?: string | null
        players?: number
      }
      const phase = state.phase ?? ''
      const roundId = state.roundId ? String(state.roundId) : ''
      const already = state.players ?? 0

      if (phase === 'betting' && roundId && roundId !== filledRound && already < 40) {
        filledRound = roundId
        const need = Math.max(CRASH_BOTS - already, 50)
        console.log(`[crash] round ${roundId.slice(0, 8)}… filling ≥${need} seats (have ${already})`)
        const result = await fillCrashCrowd(need)
        if (result) {
          console.log(
            `[crash] seated ${result.seated} (skipped ${result.skipped}) · players should read 50+`,
          )
        }
      }
      if (phase !== 'betting') filledRound = filledRound // keep until next betting round id changes
      await sleep(800)
    } catch (error) {
      console.warn('[crash-status]', (error as Error).message)
      await sleep(2500)
    }
  }
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

async function mapPool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>) {
  let cursor = 0
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      await fn(items[index])
    }
  })
  await Promise.all(workers)
}

async function chatWorker(bots: Bot[], stop: { value: boolean }) {
  while (!stop.value) {
    const bot = bots[Math.floor(Math.random() * bots.length)]
    await sendChat(bot)
    await sleep(jitter(CHAT_EVERY_MS, CHAT_EVERY_MS * 3))
  }
}

async function betWorker(bots: Bot[], stop: { value: boolean }) {
  while (!stop.value) {
    const bot = bots[Math.floor(Math.random() * bots.length)]
    await placeInstantBet(bot)
    await sleep(jitter(BET_EVERY_MS, BET_EVERY_MS * 2.5))
  }
}

async function loginPool(): Promise<Bot[]> {
  const indexes = shuffle(Array.from({ length: BOT_POOL }, (_, i) => i)).slice(0, ACTIVE_BOTS)
  const bots: Bot[] = []
  await mapPool(indexes, 4, async (index) => {
    const username = botUsername(index)
    try {
      const bot = await loginBot(username)
      if (bot) bots.push(bot)
      else console.warn(`[login] failed ${username}`)
    } catch (error) {
      console.warn(`[login] ${username}: ${(error as Error).message}`)
    }
    await sleep(60)
  })
  return bots
}

async function waitForServer(stop: { value: boolean }) {
  while (!stop.value) {
    try {
      const res = await fetch(`${BASE_URL}/api/crash/status`, {
        signal: AbortSignal.timeout(15_000),
      })
      if (res.ok) return
    } catch {
      /* server is still compiling */
    }
    await sleep(1500)
  }
}

async function main() {
  console.log(`Live bots → ${BASE_URL}`)

  const stop = { value: false }
  const onStop = () => {
    stop.value = true
  }
  process.on('SIGINT', onStop)
  process.on('SIGTERM', onStop)

  await waitForServer(stop)
  if (stop.value) return

  // Start filling crash rounds right away while chat/bet actors sign in.
  const crashTask = crashLoop(stop)

  let bots: Bot[] = []
  while (!stop.value && bots.length < 8) {
    console.log(`Signing in ${ACTIVE_BOTS} chat/bet actors…`)
    bots = await loginPool()
    if (bots.length < 8) {
      console.warn(`Only signed in ${bots.length} bots; retrying in 3s…`)
      await sleep(3000)
    }
  }
  if (stop.value) return

  console.log(`Active actors: ${bots.length} · crash crowd target: ${CRASH_BOTS}+ per round`)
  console.log('Press Ctrl+C to stop.\n')

  // Crash crowd first — chat/instant bets are secondary so they don't starve the DB pool.
  const workers = [
    crashTask,
    chatWorker(bots, stop),
    betWorker(bots, stop),
  ]

  let ticks = 0
  while (!stop.value) {
    await sleep(10_000)
    ticks++
    if (ticks % 3 === 0) {
      console.log(`[live] still running · ${bots.length} actors · ${new Date().toLocaleTimeString()}`)
    }
  }

  await Promise.race([Promise.allSettled(workers), sleep(2000)])
  console.log('Stopped.')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
