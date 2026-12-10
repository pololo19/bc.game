'use client'

import { useMemo, useRef, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame, HistoryChip } from './GameFrame'
import { Tabs } from '@/components/ui/Tabs'
import { useBet } from './useBet'
import { wheelRing, type WheelRisk, type WheelSegments } from '@/lib/games/wheel'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

const SPIN_MS = 1400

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
  const payoutTiers = useMemo(() => {
    const counts = new Map<number, number>()
    for (const m of ring) counts.set(m, (counts.get(m) ?? 0) + 1)
    return [...counts.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([multiplier, count]) => ({
        multiplier,
        count,
        chance: ((count / ring.length) * 100).toFixed(count / ring.length < 0.1 ? 1 : 0),
      }))
  }, [ring])
  const conic = useMemo(() => {
    const stops = ring.flatMap((m, i) => {
      const start = (i / ring.length) * 100
      const end = ((i + 1) / ring.length) * 100
      const color = sliceColor(m)
      return [`${color} ${start}%`, `${color} ${end}%`]
    })
    return `conic-gradient(from 0deg, ${stops.join(', ')})`
  }, [ring])

  const landedMultiplier = landed === null ? null : ring[landed]

  async function play() {
    if (spinning) return
    const response = await bet({ game: 'wheel', currency, wager, segments, risk }, SPIN_MS)
    if (!response) return

    const index = response.outcome.index as number
    setSpinning(true)
    setLanded(null)

    // Always spin forward by whole turns plus the offset to the winning slice,
    // so the wheel never appears to rewind between rounds.
    turns.current += 3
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
        <div className="flex w-full max-w-2xl flex-col items-center justify-between gap-6 px-2 pt-5 pb-2">
          <div className="relative aspect-square w-full max-w-[400px]">
            {/* Ambient stage glow reacting to spin & outcome */}
            <div
              className={cn(
                'pointer-events-none absolute inset-[8%] rounded-full blur-3xl transition-all duration-500',
                spinning
                  ? 'scale-105 bg-[#00bae6]/25'
                  : landedMultiplier === null
                    ? 'bg-[#7C5CFF]/20'
                    : landedMultiplier >= 1
                      ? 'scale-105 bg-[#00bae6]/30'
                      : 'bg-[#ff5c5c]/25',
              )}
              aria-hidden
            />

            {/* Metallic outer casino rim with 24 LED studs */}
            <div className="absolute inset-[2%] rounded-full bg-gradient-to-b from-[#fde68a] via-[#f59e0b] to-[#92400e] p-[12px] shadow-[0_18px_50px_rgba(0,0,0,0.65),inset_0_2px_4px_rgba(255,255,255,0.5)]">
              {/* 24 rim LED studs */}
              {Array.from({ length: 24 }).map((_, idx) => (
                <span
                  key={`bulb-${idx}`}
                  aria-hidden
                  className="pointer-events-none absolute inset-[3px]"
                  style={{ transform: `rotate(${idx * 15}deg)` }}
                >
                  <span
                    className={cn(
                      'mx-auto block size-[5px] rounded-full',
                      idx % 2 === 0
                        ? 'bg-[#fef9c3] shadow-[0_0_7px_#fef08a]'
                        : 'bg-[#fbbf24]/75',
                      spinning && 'animate-pulse',
                    )}
                  />
                </span>
              ))}

              {/* Inner dark bezel recess */}
              <div className="relative size-full rounded-full bg-[#071120] p-[4px] shadow-[inset_0_4px_12px_rgba(0,0,0,0.85)]">
                {/* Rotating wheel disc */}
                <div
                  className="relative size-full overflow-hidden rounded-full transition-transform"
                  style={{
                    background: conic,
                    transform: `rotate(${rotation}deg)`,
                    transitionDuration: spinning ? `${SPIN_MS}ms` : '0ms',
                    transitionTimingFunction: 'cubic-bezier(0.15, 0.9, 0.2, 1)',
                  }}
                >
                  {/* Winning slice highlight */}
                  {!spinning && landed !== null && (
                    <div
                      className="pointer-events-none absolute inset-0 z-[1] bg-white/25"
                      style={{ clipPath: wedgeClip(landed, sliceAngle) }}
                    />
                  )}

                  {/* Subtle depth & sheen over slices */}
                  <div
                    className="pointer-events-none absolute inset-0 z-[1] rounded-full"
                    style={{
                      background:
                        'radial-gradient(circle at center, rgba(0,0,0,0.28) 0%, rgba(255,255,255,0.08) 54%, rgba(0,0,0,0.34) 100%)',
                    }}
                  />

                  {/* Crisp hair-thin slice dividers */}
                  {ring.map((_, i) => (
                    <div
                      key={`sep-${i}`}
                      className="pointer-events-none absolute top-0 left-1/2 z-[2] h-1/2 origin-bottom bg-black/35"
                      style={{
                        width: segments >= 40 ? '1px' : '1.5px',
                        transform: `translateX(-50%) rotate(${i * sliceAngle}deg)`,
                      }}
                    />
                  ))}

                  {/* Slice multiplier labels (for <= 20 segments) */}
                  {segments <= 20 &&
                    ring.map((multiplier, i) => {
                      const mid = ((i + 0.5) * sliceAngle - 90) * (Math.PI / 180)
                      const x = 50 + Math.cos(mid) * 34
                      const y = 50 + Math.sin(mid) * 34
                      return (
                        <span
                          key={`label-${i}`}
                          className="pointer-events-none absolute z-[3] text-[11px] font-black tracking-tight text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]"
                          style={{
                            left: `${x}%`,
                            top: `${y}%`,
                            transform: `translate(-50%, -50%) rotate(${(i + 0.5) * sliceAngle}deg)`,
                          }}
                        >
                          {multiplier}×
                        </span>
                      )
                    })}
                </div>

                {/* Fixed layered center medallion — clickable to spin */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-[29.5%] z-20 rounded-full bg-gradient-to-b from-[#fef08a] via-[#f59e0b] to-[#92400e] p-[3.5px] shadow-[0_10px_28px_rgba(0,0,0,0.75),0_0_24px_rgba(245,158,11,0.3)]"
                >
                  <div className="size-full rounded-full bg-gradient-to-b from-[#172a45] to-[#071120] p-[5px] shadow-[inset_0_3px_8px_rgba(0,0,0,0.85)]">
                    <div className="size-full rounded-full border border-[#fbbf24]/35 bg-[#091526]" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void play()}
                  disabled={busy || spinning}
                  aria-label="Spin the wheel"
                  className={cn(
                    'group absolute inset-[34.5%] z-30 flex flex-col items-center justify-center overflow-hidden rounded-full border-2 border-[#fde68a]/80 text-white transition-all duration-150',
                    landedMultiplier !== null && !spinning && landedMultiplier === 0
                      ? 'bg-[radial-gradient(circle_at_35%_25%,#fb7185_0%,#e11d48_48%,#881337_100%)] shadow-[inset_0_3px_6px_rgba(255,255,255,0.45),inset_0_-4px_10px_rgba(76,5,25,0.8),0_6px_20px_rgba(225,29,72,0.45)]'
                      : 'bg-[radial-gradient(circle_at_35%_25%,#67e8f9_0%,#00bae6_45%,#0369a1_100%)] shadow-[inset_0_3px_6px_rgba(255,255,255,0.6),inset_0_-4px_10px_rgba(3,53,84,0.8),0_6px_20px_rgba(0,186,230,0.45)]',
                    busy || spinning
                      ? 'cursor-default opacity-90'
                      : 'cursor-pointer hover:scale-[1.04] hover:brightness-110 active:scale-95',
                  )}
                >
                  {/* Top specular highlight */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-[15%] top-[6%] h-[34%] rounded-full bg-gradient-to-b from-white/55 to-transparent"
                  />
                  <span
                    key={landed === null ? 'idle' : landed}
                    className={cn(
                      'tabular relative text-xl font-black leading-none tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] sm:text-2xl',
                      landed !== null && !spinning && 'animate-pop',
                    )}
                  >
                    {spinning ? '•••' : landedMultiplier === null ? 'SPIN' : `${landedMultiplier}×`}
                  </span>
                  <span className="relative mt-1 text-[9px] font-extrabold tracking-[0.18em] text-white/85 uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
                    {segments} SEG
                  </span>
                </button>
              </div>
            </div>

            {/* Crisp top pointer */}
            <div
              className="pointer-events-none absolute left-1/2 top-0 z-40 flex -translate-x-1/2 flex-col items-center"
              aria-hidden
            >
              <div className="size-3.5 rounded-full border-2 border-[#78350f] bg-[#fef08a] shadow-[0_2px_6px_rgba(0,0,0,0.65)]" />
              <div className="-mt-1 h-0 w-0 border-x-[13px] border-t-[24px] border-x-transparent border-t-[#fbbf24] drop-shadow-[0_4px_8px_rgba(0,0,0,0.7)]" />
            </div>
          </div>

          {/* Interactive payout tier strip */}
          <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4 lg:flex lg:flex-wrap lg:justify-center">
            {payoutTiers.map(({ multiplier, chance }) => {
              const active = !spinning && landedMultiplier === multiplier
              const color = sliceColor(multiplier)
              return (
                <div
                  key={multiplier}
                  className={cn(
                    'relative flex min-w-[92px] flex-1 flex-col items-center overflow-hidden rounded-xl border bg-[#0f1f36]/90 px-3 py-2 text-center transition-all duration-200',
                    active
                      ? '-translate-y-0.5 border-[#00bae6] bg-[#142d4c] shadow-[0_6px_20px_rgba(0,186,230,0.28)]'
                      : 'border-white/5',
                  )}
                >
                  <span
                    aria-hidden
                    className="absolute inset-x-0 top-0 h-[3px]"
                    style={{ background: color }}
                  />
                  <span className="tabular text-sm font-extrabold text-white">{multiplier}×</span>
                  <span className="tabular mt-0.5 text-[10px] font-medium text-[#94a3b8]">
                    {chance}%
                  </span>
                </div>
              )
            })}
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
                      ? 'bg-elevated text-white ring-1 ring-brand/60'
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

function wedgeClip(index: number, angle: number): string {
  const steps = Math.max(2, Math.ceil(angle / 6))
  const points = ['50% 50%']
  for (let step = 0; step <= steps; step++) {
    const theta = ((index * angle + (angle * step) / steps - 90) * Math.PI) / 180
    const x = 50 + Math.cos(theta) * 50
    const y = 50 + Math.sin(theta) * 50
    points.push(`${x.toFixed(2)}% ${y.toFixed(2)}%`)
  }
  return `polygon(${points.join(',')})`
}

function sliceColor(multiplier: number): string {
  if (multiplier === 0) return '#333c4d'
  if (multiplier < 1.5) return '#4ade80'
  if (multiplier < 2.5) return '#38bdf8'
  if (multiplier < 6) return '#a78bfa'
  if (multiplier < 20) return '#fb923c'
  return '#f43f5e'
}
