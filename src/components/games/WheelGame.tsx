'use client'

import { useMemo, useRef, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame, HistoryChip } from './GameFrame'
import { Tabs } from '@/components/ui/Tabs'
import { useBet } from './useBet'
import { wheelRing, type WheelRisk, type WheelSegments } from '@/lib/games/wheel'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

const SPIN_MS = 3200

export function WheelGame() {
  const currency = useSession((s) => s.currency)
  const { bet, busy } = useBet()

  const [wager, setWager] = useState('1')
  const [segments, setSegments] = useState<WheelSegments>(20)
  const [risk, setRisk] = useState<WheelRisk>('medium')
  const [rotation, setRotation] = useState(0)
  const [landed, setLanded] = useState<number | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [history, setHistory] = useState<{ multiplier: number; won: boolean }[]>([])
  const turns = useRef(0)

  const ring = useMemo(() => wheelRing(segments, risk), [segments, risk])
  const sliceAngle = 360 / segments

  async function play() {
    if (spinning) return
    const response = await bet({ game: 'wheel', currency, wager, segments, risk })
    if (!response) return

    const index = response.outcome.index as number
    setSpinning(true)
    setLanded(null)

    // Always spin forward by whole turns plus the offset to the winning slice,
    // so the wheel never appears to rewind between rounds.
    turns.current += 5
    const target = turns.current * 360 - (index * sliceAngle + sliceAngle / 2)
    setRotation(target)

    window.setTimeout(() => {
      setSpinning(false)
      setLanded(index)
      setHistory((h) => [{ multiplier: response.multiplier, won: response.won }, ...h].slice(0, 12))
    }, SPIN_MS)
  }

  return (
    <GameFrame
      history={history.map((h, i) => (
        <HistoryChip key={i} value={`${h.multiplier}×`} won={h.won} />
      ))}
      board={
        <div className="flex w-full max-w-md flex-col items-center">
          <div className="relative aspect-square w-full max-w-sm">
            {/* Pointer */}
            <div
              className="absolute top-0 left-1/2 z-10 -translate-x-1/2"
              aria-hidden
            >
              <div className="size-0 border-x-8 border-t-[14px] border-x-transparent border-t-ink" />
            </div>

            <svg
              viewBox="-52 -52 104 104"
              className="size-full transition-transform"
              style={{
                transform: `rotate(${rotation}deg)`,
                transitionDuration: spinning ? `${SPIN_MS}ms` : '0ms',
                transitionTimingFunction: 'cubic-bezier(0.15, 0.9, 0.2, 1)',
              }}
            >
              {ring.map((multiplier, i) => (
                <path
                  key={i}
                  d={slicePath(i, sliceAngle)}
                  fill={sliceColor(multiplier)}
                  stroke="var(--color-canvas)"
                  strokeWidth={0.6}
                />
              ))}
              <circle r={30} fill="var(--color-panel)" stroke="var(--color-line)" strokeWidth={1} />
            </svg>

            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="text-center">
                <p
                  className={cn(
                    'tabular text-3xl font-black transition-colors',
                    landed === null
                      ? 'text-faint'
                      : ring[landed] >= 1
                        ? 'text-brand'
                        : 'text-danger',
                  )}
                >
                  {landed === null ? '—' : `${ring[landed]}×`}
                </p>
                <p className="mt-1 text-xs text-faint">{segments} segments</p>
              </div>
            </div>
          </div>
        </div>
      }
      controls={
        <BetControls
          wager={wager}
          onWagerChange={setWager}
          onBet={play}
          busy={busy || spinning}
          profitOnWin={null}
          betLabel={spinning ? 'Spinning…' : 'Spin'}
        >
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Risk</p>
            <Tabs
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
              ]}
              value={risk}
              onChange={setRisk}
              size="sm"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Segments</p>
            <div className="grid grid-cols-5 gap-1">
              {([10, 20, 30, 40, 50] as WheelSegments[]).map((n) => (
                <button
                  key={n}
                  onClick={() => setSegments(n)}
                  disabled={spinning}
                  className={cn(
                    'h-8 rounded-md text-xs font-semibold transition-colors disabled:opacity-50',
                    segments === n
                      ? 'bg-elevated text-ink'
                      : 'bg-surface text-muted hover:bg-elevated hover:text-ink',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-line-soft bg-surface p-3">
            <p className="mb-2 text-xs font-medium text-muted">Payouts</p>
            <div className="flex flex-wrap gap-1.5">
              {[...new Set(ring)]
                .sort((a, b) => b - a)
                .map((m) => (
                  <span
                    key={m}
                    className="tabular rounded px-1.5 py-0.5 text-[11px] font-bold text-black"
                    style={{ background: sliceColor(m) }}
                  >
                    {m}×
                  </span>
                ))}
            </div>
          </div>
        </BetControls>
      }
    />
  )
}

function slicePath(index: number, angle: number): string {
  const start = (index * angle - 90) * (Math.PI / 180)
  const end = ((index + 1) * angle - 90) * (Math.PI / 180)
  const r = 50
  const x1 = Math.cos(start) * r
  const y1 = Math.sin(start) * r
  const x2 = Math.cos(end) * r
  const y2 = Math.sin(end) * r
  const largeArc = angle > 180 ? 1 : 0
  return `M 0 0 L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`
}

function sliceColor(multiplier: number): string {
  if (multiplier === 0) return '#333c4d'
  if (multiplier < 1.5) return '#4ade80'
  if (multiplier < 2.5) return '#38bdf8'
  if (multiplier < 6) return '#a78bfa'
  if (multiplier < 20) return '#fb923c'
  return '#f43f5e'
}
