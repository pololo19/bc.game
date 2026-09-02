'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bomb, Gem } from 'lucide-react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame } from './GameFrame'
import { Button } from '@/components/ui/Button'
import { minesMultiplier } from '@/lib/games/mines'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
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

const TILES = Array.from({ length: 25 }, (_, i) => i)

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
    async (url: string, body?: unknown) => {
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
        if (data.balance) setBalance(data.game.currency, data.balance)
        return data.game as MinesView
      } catch (err) {
        toast.error((err as Error).message)
        return null
      } finally {
        setBusy(false)
        setPending(null)
      }
    },
    [setBalance],
  )

  async function start() {
    await call('/api/mines/start', { currency, wager, mineCount })
  }

  async function reveal(tile: number) {
    if (!active || busy) return
    setPending(tile)
    const next = await call('/api/mines/reveal', { tile })
    if (next?.status === 'busted') toast.error('Boom — you hit a mine')
    if (next?.status === 'cashed') toast.success(`Cleared the board for ${next.payout}`)
  }

  async function cashout() {
    const next = await call('/api/mines/cashout')
    if (next) toast.success(`Cashed out ${next.payout} ${next.currency}`)
  }

  const profit = useMemo(() => {
    const target = minesMultiplier(mineCount, 1)
    return ((Number(wager) || 0) * target - (Number(wager) || 0)).toFixed(4)
  }, [wager, mineCount])

  const revealed = game?.revealed ?? []
  const mines = game?.mines ?? []

  return (
    <GameFrame
      board={
        <div className="w-full max-w-md">
          <div className="grid grid-cols-5 gap-2">
            {TILES.map((tile) => {
              const isRevealed = revealed.includes(tile)
              const isMine = mines.includes(tile)
              const exposed = game?.status !== 'active' && game !== null
              const showGem = isRevealed && !isMine
              const showMine = isMine && (isRevealed || exposed)

              return (
                <button
                  key={tile}
                  onClick={() => reveal(tile)}
                  disabled={!active || isRevealed || busy}
                  aria-label={`Tile ${tile + 1}`}
                  className={cn(
                    'grid aspect-square place-items-center rounded-xl border transition-all duration-150',
                    showMine
                      ? 'border-danger/50 bg-danger/15'
                      : showGem
                        ? 'animate-pop border-brand/50 bg-brand/15'
                        : exposed
                          ? 'border-line-soft bg-surface/50 opacity-50'
                          : 'border-line bg-elevated hover:border-brand/40 hover:bg-line active:scale-95',
                    !active && !exposed && 'cursor-not-allowed opacity-60',
                    pending === tile && 'animate-pulse',
                  )}
                >
                  {showMine && <Bomb className="size-6 text-danger" />}
                  {showGem && <Gem className="size-6 text-brand" />}
                </button>
              )
            })}
          </div>

          {active && revealed.length > 0 && (
            <div className="mt-4 flex items-center justify-center gap-6 text-sm">
              <span className="text-muted">
                Current <span className="tabular font-semibold text-brand">{game.multiplier.toFixed(2)}×</span>
              </span>
              {game.nextMultiplier && (
                <span className="text-muted">
                  Next <span className="tabular font-semibold text-ink">{game.nextMultiplier.toFixed(2)}×</span>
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
                  : `Cash out ${(Number(game.wager) * game.multiplier).toFixed(4)}`}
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
