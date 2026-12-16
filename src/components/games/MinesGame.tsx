'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { formatUsdAmount, getCurrency, usdToStake } from '@/lib/currencies'
import { GameFrame } from './GameFrame'
import { MinesBoard } from './MinesBoard'
import { Button } from '@/components/ui/Button'
import { minesMultiplier } from '@/lib/games/mines'
import { holdWager, useSession } from '@/store/session'
import { cn } from '@/lib/utils'

interface MinesView {
  id: string
  currency: string
  wager: string
  mineCount: number
  revealed: number[]
  status: 'active' | 'busted' | 'cashed'
  multiplier: number
  nextMultiplier: number | null
  payout: string
  mines: number[] | null
}

export function MinesGame() {
  const { currency, user, setBalance } = useSession()
  const [wager, setWager] = useState('1')
  const [mineCount, setMineCount] = useState(3)
  const [game, setGame] = useState<MinesView | null>(null)
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<number | null>(null)

  const active = game?.status === 'active'

  // Resume a round that survived a refresh — the board lives server-side.
  useEffect(() => {
    if (!user) return
    fetch('/api/mines/active')
      .then((r) => r.json())
      .then((d) => {
        if (d.game) setGame(d.game)
      })
      .catch(() => {})
  }, [user])

  const call = useCallback(
    async (url: string, body?: unknown, settleWager?: ReturnType<typeof holdWager>) => {
      setBusy(true)
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          ...(body ? { body: JSON.stringify(body) } : {}),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? 'Request failed')
        setGame(data.game)
        if (settleWager) settleWager(data.balance)
        else if (data.balance) setBalance(data.game.currency, data.balance)
        return data.game as MinesView
      } catch {
        settleWager?.()
        return null
      } finally {
        setBusy(false)
        setPending(null)
      }
    },
    [setBalance],
  )

  async function start() {
    if (busy || active) return
    const nativeWager = usdToStake(wager, currency)
    await call('/api/mines/start', { currency, wager: nativeWager, mineCount }, holdWager(currency, nativeWager))
  }

  async function reveal(tile: number) {
    if (!active || busy) return
    setPending(tile)
    await call('/api/mines/reveal', { tile })
  }

  async function cashout() {
    await call('/api/mines/cashout')
  }

  const profit = useMemo(() => {
    const target = minesMultiplier(mineCount, 1)
    return ((Number(wager) || 0) * target - (Number(wager) || 0)).toFixed(2)
  }, [wager, mineCount])

  const revealed = game?.revealed ?? []
  const mines = game?.mines ?? []
  const expose = game?.status !== 'active' && game !== null

  return (
    <GameFrame
      stageClassName="bg-[radial-gradient(circle_at_50%_42%,#1e334d_0%,#121c2c_52%,#0a1018_100%)]"
      board={
        <div className="flex w-full max-w-md flex-col items-center">
          <MinesBoard
            revealed={revealed}
            mines={mines}
            expose={expose}
            active={!!active}
            busy={busy}
            pending={pending}
            onReveal={reveal}
          />

          {active && revealed.length > 0 && (
            <div className="mt-5 flex items-center justify-center gap-6 text-sm">
              <span className="text-muted">
                Current{' '}
                <span className="tabular font-semibold text-brand">{game.multiplier.toFixed(2)}×</span>
              </span>
              {game.nextMultiplier && (
                <span className="text-muted">
                  Next{' '}
                  <span className="tabular font-semibold text-ink">{game.nextMultiplier.toFixed(2)}×</span>
                </span>
              )}
            </div>
          )}
        </div>
      }
      controls={
        <BetControls
          wager={wager}
          onWagerChange={setWager}
          onBet={start}
          busy={busy && !active}
          betDisabled={active}
          betLabel={active ? 'Round in progress' : 'Bet'}
          profitOnWin={active ? null : profit}
          footer={
            active ? (
              <Button
                variant="gold"
                size="xl"
                onClick={cashout}
                loading={busy}
                disabled={revealed.length === 0}
                className="w-full"
              >
                {revealed.length === 0
                  ? 'Pick a tile first'
                  : `Cash out ${formatUsdAmount(Number(game.wager) * game.multiplier * getCurrency(game.currency).usdRate)}`}
              </Button>
            ) : null
          }
        >
          <label className="block">
            <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
              Mines
              <span className="text-faint">{mineCount}</span>
            </span>
            <input
              type="range"
              min={1}
              max={24}
              value={mineCount}
              disabled={active}
              onChange={(e) => setMineCount(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface accent-brand disabled:opacity-50"
            />
          </label>

          <div className="grid grid-cols-4 gap-1.5">
            {[1, 3, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setMineCount(n)}
                disabled={active}
                className={cn(
                  'h-8 rounded-md text-xs font-semibold transition-colors disabled:opacity-50',
                  mineCount === n
                    ? 'bg-elevated text-ink'
                    : 'bg-surface text-muted hover:bg-elevated hover:text-ink',
                )}
              >
                {n}
              </button>
            ))}
          </div>

          <div className="rounded-lg border border-line-soft bg-surface p-3 text-xs">
            <p className="mb-1 text-muted">First gem pays</p>
            <p className="tabular font-semibold text-brand">
              {minesMultiplier(mineCount, 1).toFixed(2)}×
            </p>
          </div>
        </BetControls>
      }
    />
  )
}
