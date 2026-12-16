import 'server-only'
import { PREDICTION_ASSETS } from './price-feed'

/**
 * Live USDT spot prints from Binance.
 * Prefer the combined trade WebSocket (sub-second); REST is bootstrap + fallback.
 */

const BINANCE_SYMBOL: Record<string, string> = {
  ETH: 'ETHUSDT',
  BNB: 'BNBUSDT',
  MATIC: 'MATICUSDT',
  AVAX: 'AVAXUSDT',
  FTM: 'FTMUSDT',
  CRO: 'CROUSDT',
  TRX: 'TRXUSDT',
  SOL: 'SOLUSDT',
  BTC: 'BTCUSDT',
  XLM: 'XLMUSDT',
}

const FALLBACK: Record<string, number> = Object.fromEntries(
  PREDICTION_ASSETS.map((a) => [a.symbol, a.basePrice]),
)

const cache = new Map<string, { price: number; at: number }>()
let started = false
let restTimer: ReturnType<typeof setInterval> | null = null
let socket: WebSocket | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null

export function getCachedLivePrice(symbol: string): number {
  const hit = cache.get(symbol)
  if (hit) return hit.price
  return FALLBACK[symbol] ?? 0
}

export function ensureLivePricePoller(): void {
  if (started) return
  started = true
  void refreshLivePrices()
  connectTradeStream()
  // REST keeps the cache warm if the socket drops.
  restTimer = setInterval(() => {
    void refreshLivePrices()
  }, 2_500)
}

function connectTradeStream(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  try {
    socket?.close()
  } catch {
    /* ignore */
  }

  const streams = Object.values(BINANCE_SYMBOL)
    .map((s) => `${s.toLowerCase()}@trade`)
    .join('/')
  const url = `wss://stream.binance.com:9443/stream?streams=${streams}`

  try {
    const ws = new WebSocket(url)
    socket = ws

    ws.addEventListener('message', (event) => {
      try {
        const payload = JSON.parse(String(event.data)) as {
          data?: { s?: string; p?: string }
        }
        const sym = payload.data?.s
        const raw = payload.data?.p
        if (!sym || !raw) return
        const price = Number(raw)
        if (!Number.isFinite(price) || price <= 0) return
        const asset = Object.entries(BINANCE_SYMBOL).find(([, pair]) => pair === sym)?.[0]
        if (!asset) return
        cache.set(asset, { price, at: Date.now() })
      } catch {
        /* ignore malformed frames */
      }
    })

    ws.addEventListener('close', () => {
      socket = null
      reconnectTimer = setTimeout(() => connectTradeStream(), 1_500)
    })

    ws.addEventListener('error', () => {
      try {
        ws.close()
      } catch {
        /* ignore */
      }
    })
  } catch {
    reconnectTimer = setTimeout(() => connectTradeStream(), 2_000)
  }
}

async function refreshLivePrices(): Promise<void> {
  await Promise.all(
    Object.keys(BINANCE_SYMBOL).map(async (symbol) => {
      const pair = BINANCE_SYMBOL[symbol]!
      try {
        const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${pair}`, {
          cache: 'no-store',
          signal: AbortSignal.timeout(2500),
        })
        if (!res.ok) return
        const data = (await res.json()) as { price?: string }
        const price = Number(data.price)
        if (!Number.isFinite(price) || price <= 0) return
        const prev = cache.get(symbol)
        // Don't clobber a fresher websocket print with a slower REST snapshot.
        if (prev && Date.now() - prev.at < 800) return
        cache.set(symbol, { price, at: Date.now() })
      } catch {
        /* keep last */
      }
    }),
  )
}
