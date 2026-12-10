'use client'

import { useEffect, useRef } from 'react'
import { getCurrency, isCurrency } from '@/lib/currencies'
import { toast } from '@/store/toast'
import { formatMultiplier } from '@/lib/utils'

interface FeedBet {
  id: string
  username: string
  game: string
  currency: string
  wager: string
  multiplier: number
  payout: string
  profit: string
  won: boolean
  at: number
}

const GAME_LABEL: Record<string, string> = {
  dice: 'Dice',
  limbo: 'Limbo',
  mines: 'Mines',
  plinko: 'Plinko',
  wheel: 'Wheel',
  crash: 'Crash',
  trenball: 'Trenball',
  lottery: 'Lottery',
  prediction: 'Up & Down',
}

/** Dollar profit a win must clear before it is announced. */
const BIG_PROFIT_USD = 500

function profitUsd(profit: string, currency: string): number {
  const amount = Number.parseFloat(profit)
  if (!Number.isFinite(amount) || !isCurrency(currency)) return 0
  const rate = getCurrency(currency).usdRate
  return amount * rate
}

function isBigWin(bet: FeedBet): boolean {
  return bet.won && profitUsd(bet.profit, bet.currency) >= BIG_PROFIT_USD
}

/** How long one announcement stays up before the next takes the slot. */
const SHOW_MS = 5_000

const EXTRA_NAMES = [
  'Lucky', 'Silent', 'Crypto', 'Neon', 'Golden', 'Rapid', 'Cosmic', 'Frost',
  'Quantum', 'Turbo', 'Nova', 'Alpha', 'Rogue', 'Storm', 'Viper', 'Zenith',
]
const EXTRA_NOUNS = ['Whale', 'Fox', 'Wolf', 'Tiger', 'Shark', 'Panda', 'Dragon', 'Ace']
const EXTRA_GAMES = Object.values(GAME_LABEL).filter((name) => name !== 'Up & Down')
const EXTRA_HITS = [10, 12.5, 15, 25, 49.99, 50, 75, 100, 250]

interface Notice {
  key: string
  message: string
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!
}

function formatNotice(name: string, game: string, multiplier: number, profit: string, currency: string): string {
  return `${game}\n${name} · ${formatMultiplier(multiplier)} · +${profit} ${currency}`
}

/** One $500+ win. Games rotate in order so the corner is not a Crash-only flood. */
function fillerNotice(game: string): Notice {
  const name = `${pick(EXTRA_NAMES)}${pick(EXTRA_NOUNS)}${String(Math.floor(Math.random() * 4200)).padStart(4, '0')}`
  const multiplier = pick(EXTRA_HITS)
  const profit = (BIG_PROFIT_USD + Math.random() * 2_500).toFixed(2)
  return {
    key: `extra:${game}:${name}`,
    message: formatNotice(name, game, multiplier, profit, 'USDT'),
  }
}

/**
 * Listens to the live bet feed and pops a lobby-wide big-win alert.
 * Mount once in AppShell so every page sees it.
 */
export function BigWinAlerts() {
  const seen = useRef(new Set<string>())

  useEffect(() => {
    const source = new EventSource('/api/feed')
    const queue: Notice[] = []
    let gameCursor = 0

    const enqueue = (notice: Notice) => {
      if (queue.some((item) => item.key === notice.key)) return
      // A real win takes the next slot. Keep at most one filler behind it.
      const filler = queue.filter((item) => item.key.startsWith('extra:')).slice(0, 1)
      queue.length = 0
      queue.push(notice, ...filler)
    }

    const showNext = () => {
      if (queue.length === 0) {
        const game = EXTRA_GAMES[gameCursor % EXTRA_GAMES.length]!
        gameCursor += 1
        queue.push(fillerNotice(game))
      }
      const next = queue.shift()
      if (next) toast.win(next.message)
    }

    const onBet = (e: Event) => {
      let bet: FeedBet
      try {
        bet = JSON.parse((e as MessageEvent).data) as FeedBet
      } catch {
        return
      }
      if (!isBigWin(bet) || seen.current.has(bet.id)) return
      seen.current.add(bet.id)
      if (seen.current.size > 200) {
        const first = seen.current.values().next().value
        if (first) seen.current.delete(first)
      }

      const game = GAME_LABEL[bet.game] ?? bet.game
      enqueue({
        key: bet.id,
        message: formatNotice(bet.username, game, bet.multiplier, bet.profit, bet.currency),
      })
    }

    source.addEventListener('bet', onBet)
    showNext()
    const timer = window.setInterval(showNext, SHOW_MS)

    return () => {
      window.clearInterval(timer)
      source.removeEventListener('bet', onBet)
      source.close()
    }
  }, [])

  return null
}
