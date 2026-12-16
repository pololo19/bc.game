'use client'

import { useMemo, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame, HistoryChip } from './GameFrame'
import { useBet, pushHistory, type BetResponse } from './useBet'
import { Tabs } from '@/components/ui/Tabs'
import { diceMultiplier, diceWinChance, type DiceDirection } from '@/lib/games/dice'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

export function DiceGame() {
  const currency = useSession((s) => s.currency)
  const { bet, busy } = useBet()

  const [wager, setWager] = useState('1')
  const [target, setTarget] = useState(50)
  const [direction, setDirection] = useState<DiceDirection>('over')
  const [result, setResult] = useState<BetResponse | null>(null)
  const [history, setHistory] = useState<{ roll: number; won: boolean }[]>([])

  const multiplier = useMemo(() => diceMultiplier({ target, direction }), [target, direction])
  const winChance = useMemo(() => diceWinChance({ target, direction }), [target, direction])
  const profit = useMemo(
    () => ((Number(wager) || 0) * multiplier - (Number(wager) || 0)).toFixed(2),
    [wager, multiplier],
  )

  const roll = (result?.outcome.roll as number | undefined) ?? null

  async function play() {
    const response = await bet({ game: 'dice', currency, wager, target, direction })
    if (!response) return
    setResult(response)
    setHistory((h) => pushHistory(h, { roll: response.outcome.roll as number, won: response.won }))
  }

  /** Where the winning band starts and how wide it is, as percentages. */
  const band = direction === 'under' ? { left: 0, width: target } : { left: target, width: 100 - target }

  return (
    <GameFrame
      history={history.map((h, i) => (
        <HistoryChip key={i} value={h.roll.toFixed(2)} won={h.won} />
      ))}
      board={
        <div className="w-full max-w-2xl">
          <div
            className={cn(
              'tabular mb-10 text-center text-6xl font-black transition-colors sm:text-7xl',
              result === null ? 'text-faint' : result.won ? 'text-brand' : 'text-danger',
            )}
          >
            {roll === null ? '00.00' : roll.toFixed(2)}
          </div>

          <div className="relative px-1">
            {/* Track */}
            <div className="relative h-3 rounded-full bg-danger/70">
              <div
                className="absolute inset-y-0 rounded-full bg-brand transition-all duration-150"
                style={{ left: `${band.left}%`, width: `${band.width}%` }}
              />
              {roll !== null && (
                <div
                  className="animate-pop absolute -top-1.5 z-10 -translate-x-1/2"
                  style={{ left: `${roll}%` }}
                >
                  <div
                    className={cn(
                      'size-6 rotate-45 rounded-md border-2',
                      result?.won ? 'border-brand bg-brand/30' : 'border-danger bg-danger/30',
                    )}
                  />
                </div>
              )}
            </div>

            <input
              type="range"
              min={2}
              max={98}
              step={0.01}
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              aria-label="Roll target"
              className="absolute inset-x-1 -top-2.5 h-8 w-[calc(100%-0.5rem)] cursor-pointer appearance-none bg-transparent
                [&::-webkit-slider-thumb]:size-8 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-lg
                [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-black/30 [&::-webkit-slider-thumb]:bg-info
                [&::-moz-range-thumb]:size-8 [&::-moz-range-thumb]:rounded-lg [&::-moz-range-thumb]:border-2
                [&::-moz-range-thumb]:border-black/30 [&::-moz-range-thumb]:bg-info"
            />

            <div className="tabular mt-6 flex justify-between text-xs text-faint">
              {[0, 25, 50, 75, 100].map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
          </div>
        </div>
      }
      controls={
        <BetControls
          wager={wager}
          onWagerChange={setWager}
          onBet={play}
          busy={busy}
          profitOnWin={profit}
          betLabel="Roll Dice"
        >
          <Tabs
            options={[
              { value: 'under', label: 'Roll Under' },
              { value: 'over', label: 'Roll Over' },
            ]}
            value={direction}
            onChange={setDirection}
          />

          <div className="grid grid-cols-2 gap-2">
            <Field
              label="Multiplier"
              value={multiplier.toFixed(4)}
              onChange={(next) => {
                const m = Number(next)
                if (!Number.isFinite(m) || m < 1.0102) return
                const chance = 99 / m
                setTarget(clamp(direction === 'under' ? chance : 100 - chance))
              }}
            />
            <Field
              label="Win Chance"
              suffix="%"
              value={winChance.toFixed(4)}
              onChange={(next) => {
                const c = Number(next)
                if (!Number.isFinite(c) || c <= 0 || c >= 99) return
                setTarget(clamp(direction === 'under' ? c : 100 - c))
              }}
            />
          </div>

          <Field
            label={direction === 'under' ? 'Roll under' : 'Roll over'}
            value={target.toFixed(2)}
            onChange={(next) => {
              const t = Number(next)
              if (Number.isFinite(t)) setTarget(clamp(t))
            }}
          />
        </BetControls>
      }
    />
  )
}

function clamp(value: number) {
  return Math.min(98, Math.max(2, Math.round(value * 100) / 100))
}

function Field({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  suffix?: string
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>
      <span className="flex items-center gap-1 rounded-lg border border-line bg-surface px-3 focus-within:border-brand/60">
        <input
          type="number"
          step="any"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="tabular no-spin h-10 w-full min-w-0 bg-transparent text-sm outline-none"
        />
        {suffix && <span className="shrink-0 text-xs text-faint">{suffix}</span>}
      </span>
    </label>
  )
}
