'use client'

import { useMemo, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame, HistoryChip } from './GameFrame'
import { useBet, pushHistory, type BetResponse } from './useBet'
import { useSession } from '@/store/session'
import { cn, formatMultiplier } from '@/lib/utils'

export function LimboGame() {
  const currency = useSession((s) => s.currency)
  const { bet, busy } = useBet()

  const [wager, setWager] = useState('1')
  const [targetMultiplier, setTarget] = useState(2)
  const [result, setResult] = useState<BetResponse | null>(null)
  const [history, setHistory] = useState<{ value: number; won: boolean }[]>([])

  const winChance = useMemo(() => 99 / targetMultiplier, [targetMultiplier])
  const profit = useMemo(
    () => ((Number(wager) || 0) * targetMultiplier - (Number(wager) || 0)).toFixed(4),
    [wager, targetMultiplier],
  )

  async function play() {
    const response = await bet({ game: 'limbo', currency, wager, targetMultiplier })
    if (!response) return
    setResult(response)
    setHistory((h) => pushHistory(h, { value: response.outcome.result as number, won: response.won }))
  }

  const shown = (result?.outcome.result as number | undefined) ?? null

  return (
    <GameFrame
      history={history.map((h, i) => (
        <HistoryChip key={i} value={formatMultiplier(h.value)} won={h.won} />
      ))}
      board={
        <div className="text-center">
          <div
            key={result?.betId}
            className={cn(
              'tabular animate-pop text-7xl font-black tracking-tight sm:text-8xl',
              shown === null ? 'text-faint' : result?.won ? 'text-brand' : 'text-danger',
            )}
          >
            {shown === null ? '1.00' : shown.toFixed(2)}
            <span className="text-4xl sm:text-5xl">×</span>
          </div>
          <p className="mt-6 text-sm text-muted">
            Target <span className="tabular font-semibold text-ink">{targetMultiplier.toFixed(2)}×</span>
            <span className="mx-2 text-faint">·</span>
            Win chance <span className="tabular font-semibold text-ink">{winChance.toFixed(4)}%</span>
          </p>
        </div>
      }
      controls={
        <BetControls
          wager={wager}
          onWagerChange={setWager}
          onBet={play}
          busy={busy}
          profitOnWin={profit}
          betLabel="Bet"
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Target multiplier</span>
            <span className="flex items-center gap-1 rounded-lg border border-line bg-surface px-3 focus-within:border-brand/60">
              <input
                type="number"
                min={1.01}
                step="any"
                value={targetMultiplier}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v)) setTarget(Math.max(1.01, Math.min(1_000_000, v)))
                }}
                className="tabular no-spin h-10 w-full min-w-0 bg-transparent text-sm outline-none"
              />
              <span className="shrink-0 text-xs text-faint">×</span>
            </span>
          </label>

          <div className="grid grid-cols-4 gap-1.5">
            {[1.5, 2, 5, 10].map((m) => (
              <button
                key={m}
                onClick={() => setTarget(m)}
                className={cn(
                  'h-8 rounded-md text-xs font-semibold transition-colors',
                  targetMultiplier === m
                    ? 'bg-elevated text-ink'
                    : 'bg-surface text-muted hover:bg-elevated hover:text-ink',
                )}
              >
                {m}×
              </button>
            ))}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Win chance</p>
            <div className="tabular rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
              {winChance.toFixed(4)}%
            </div>
          </div>
        </BetControls>
      }
    />
  )
}
