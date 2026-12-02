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
        <div className="flex w-full max-w-lg flex-col items-center pt-6">
          <div className="relative aspect-square w-full max-w-[440px]">
            <div className="absolute inset-[12%] rounded-full bg-[#7C5CFF]/20 blur-3xl" aria-hidden />

            <div
              className="absolute inset-[6%] transition-transform"
              style={{
                transform: `rotate(${rotation}deg)`,
                transitionDuration: spinning ? `${SPIN_MS}ms` : '0ms',
                transitionTimingFunction: 'cubic-bezier(0.15, 0.9, 0.2, 1)',
              }}
            >
              {ring.map((multiplier, i) => (
                <div
                  key={i}
                  className="absolute inset-0"
                  style={{
                    backgroundImage: `url(${sliceTexture(multiplier)})`,
                    backgroundSize: 'cover',
                    clipPath: wedgeClip(i, sliceAngle),
                    filter: !spinning && landed === i ? 'brightness(1.35) saturate(1.15)' : undefined,
                  }}
                />
              ))}
              {ring.map((_, i) => (
                <div
                  key={`sep-${i}`}
                  className="pointer-events-none absolute top-0 left-1/2 z-[2] h-1/2 w-[2px] -translate-x-1/2 origin-bottom"
                  style={{
                    transform: `translateX(-50%) rotate(${i * sliceAngle}deg)`,
                    background:
                      'linear-gradient(to top, transparent 28%, rgba(255,236,210,0.35) 30%, rgba(255,248,235,0.95) 52%, rgba(212,165,116,0.9) 100%)',
                    boxShadow: '0 0 3px rgba(255,220,180,0.45)',
                  }}
                />
              ))}
              <div
                className="pointer-events-none absolute inset-0 z-[1] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.28), transparent 36%), radial-gradient(circle at 72% 78%, rgba(0,0,0,0.35), transparent 42%)',
                }}
              />
              {segments <= 20 &&
                ring.map((multiplier, i) => {
                  const mid = ((i + 0.5) * sliceAngle - 90) * (Math.PI / 180)
                  const x = 50 + Math.cos(mid) * 30
                  const y = 50 + Math.sin(mid) * 30
                  return (
                    <span
                      key={`label-${i}`}
                      className="absolute text-[11px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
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
              <div
                className="pointer-events-none absolute -inset-[4%] z-[9] rounded-full"
                style={{
                  background:
                    'radial-gradient(circle, transparent 58%, rgba(56,189,248,0.22) 72%, rgba(14,165,233,0.55) 86%, transparent 94%)',
                  filter: 'blur(1px)',
                }}
              />
              <img
                src="/img/games/wheel-outer-modern.png?v=1"
                alt=""
                className="pointer-events-none absolute -inset-[2%] z-10 h-[104%] w-[104%] max-w-none drop-shadow-[0_0_18px_rgba(56,189,248,0.35)]"
              />
              <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 size-[30%] -translate-x-1/2 -translate-y-1/2">
                <img
                  src="/img/games/wheel-hub-modern.png?v=2"
                  alt=""
                  className="absolute inset-0 h-full w-full max-w-none"
                />
                <div
                  className="absolute inset-[12.9%] rounded-full"
                  style={{
                    background:
                      'radial-gradient(circle at 35% 30%, #1e3a5f 0%, #0b1728 58%, #060d18 100%)',
                    boxShadow:
                      'inset 0 0 0 1px rgba(125,211,252,0.28), inset 0 8px 18px rgba(0,0,0,0.55), 0 0 12px rgba(14,165,233,0.16)',
                  }}
                />
              </div>
            </div>

            <img
              src="/img/games/wheel-needle.png?v=3"
              alt=""
              className="pointer-events-none absolute left-1/2 z-40 w-auto -translate-x-1/2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
              style={{ height: '20%', top: '-6%' }}
            />

            <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
              <div className="text-center">
                <p
                  key={landed === null ? 'idle' : landed}
                  className={cn(
                    'tabular text-[1.65rem] font-black tracking-tight transition-colors',
                    landed !== null && 'animate-pop',
                    landed === null
                      ? 'text-[#7dd3fc]/70'
                      : ring[landed] >= 1
                        ? 'text-[#7CE6FF] drop-shadow-[0_0_10px_rgba(56,189,248,0.55)]'
                        : 'text-[#ff7b7b] drop-shadow-[0_0_10px_rgba(255,92,92,0.4)]',
                  )}
                >
                  {landed === null ? '—' : `${ring[landed]}×`}
                </p>
                <p className="mt-0.5 text-[10px] font-medium tracking-[0.14em] text-[#94a3b8] uppercase">
                  {segments} segments
                </p>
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

const SLICE_TEXTURE = {
  slate: '/img/games/wheel-tex-slate.jpg',
  green: '/img/games/wheel-tex-green.jpg',
  cyan: '/img/games/wheel-tex-cyan.jpg',
  purple: '/img/games/wheel-tex-purple.jpg',
  red: '/img/games/wheel-tex-red.jpg',
} as const

function sliceTexture(multiplier: number): string {
  if (multiplier === 0) return SLICE_TEXTURE.slate
  if (multiplier < 1.5) return SLICE_TEXTURE.green
  if (multiplier < 2.5) return SLICE_TEXTURE.cyan
  if (multiplier < 6) return SLICE_TEXTURE.purple
  return SLICE_TEXTURE.red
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
