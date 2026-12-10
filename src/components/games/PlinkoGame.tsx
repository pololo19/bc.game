'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame, HistoryChip } from './GameFrame'
import { Tabs } from '@/components/ui/Tabs'
import { useBet } from './useBet'
import { PLINKO_TABLES, type PlinkoRisk, type PlinkoRows } from '@/lib/games/plinko'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

const ASSETS = {
  bg: '/img/games/plinko-board-bg.jpg',
  ball: '/img/games/plinko-ball.png',
  peg: '/img/games/plinko-peg.png',
  spark: '/img/games/plinko-hit-spark.png',
} as const

interface Ball {
  id: number
  path: number[]
  bucket: number
  multiplier: number
  startedAt: number
  durationMs: number
}

interface PegHit {
  key: string
  at: number
}

interface CardHit {
  id: number
  index: number
  multiplier: number
  won: boolean
  at: number
}

/** Snappy fall that still reads each peg bounce; scales with board height. */
function dropDuration(rows: PlinkoRows) {
  return 280 + rows * 42
}

export function PlinkoGame() {
  const currency = useSession((s) => s.currency)
  const { bet, busy } = useBet()

  const [wager, setWager] = useState('1')
  const [rows, setRows] = useState<PlinkoRows>(16)
  const [risk, setRisk] = useState<PlinkoRisk>('medium')
  const [balls, setBalls] = useState<Ball[]>([])
  const [history, setHistory] = useState<{ multiplier: number; won: boolean }[]>([])
  const [cardHits, setCardHits] = useState<CardHit[]>([])
  const [hits, setHits] = useState<PegHit[]>([])
  const nextBallId = useRef(1)
  const nextHitId = useRef(1)
  const timers = useRef<number[]>([])

  const table = PLINKO_TABLES[rows][risk]

  useEffect(() => {
    return () => {
      for (const t of timers.current) window.clearTimeout(t)
    }
  }, [])

  async function play() {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const durationMs = prefersReduced ? 0 : dropDuration(rows)
    const response = await bet({ game: 'plinko', currency, wager, rows, risk }, durationMs)
    if (!response) return
    const path = response.outcome.path as number[]
    const bucket = response.outcome.bucket as number
    const ball: Ball = {
      id: nextBallId.current++,
      path,
      bucket,
      multiplier: response.multiplier,
      startedAt: performance.now(),
      durationMs,
    }
    setBalls((prev) => [...prev, ball])

    if (!prefersReduced) {
      const stepMs = durationMs / rows
      for (let k = 1; k <= rows; k++) {
        const rights = path.slice(0, k).reduce((a, b) => a + b, 0)
        const key = `${k}:${rights}`
        const timer = window.setTimeout(() => {
          const at = performance.now()
          setHits((prev) => [...prev.filter((h) => at - h.at < 280), { key, at }])
        }, stepMs * k - stepMs * 0.08)
        timers.current.push(timer)
      }
    }

    // Result is already settled server-side; card hit + history fire on arrival.
    const landTimer = window.setTimeout(() => {
      setBalls((prev) => prev.filter((b) => b.id !== ball.id))
      const hit: CardHit = {
        id: nextHitId.current++,
        index: bucket,
        multiplier: response.multiplier,
        won: response.won,
        at: performance.now(),
      }
      setCardHits((prev) => [...prev.filter((h) => performance.now() - h.at < 900), hit])
      const clearMs = response.multiplier >= 10 ? 1100 : response.won ? 820 : 620
      const clearTimer = window.setTimeout(() => {
        setCardHits((prev) => prev.filter((h) => h.id !== hit.id))
      }, clearMs)
      timers.current.push(clearTimer)
      setHistory((h) => [{ multiplier: response.multiplier, won: response.won }, ...h].slice(0, 30))
    }, durationMs)
    timers.current.push(landTimer)
  }

  return (
    <GameFrame
      fillStage
      stageClassName="bg-[#0b0a16]"
      history={history.map((h, i) => (
        <HistoryChip key={i} value={`${h.multiplier}×`} won={h.won} />
      ))}
      board={<Board rows={rows} balls={balls} table={table} cardHits={cardHits} hits={hits} />}
      controls={
        <BetControls
          wager={wager}
          onWagerChange={setWager}
          onBet={play}
          busy={busy}
          profitOnWin={null}
          betLabel="Drop Ball"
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
            <p className="mb-1.5 text-xs font-medium text-muted">Rows</p>
            <Tabs
              options={[
                { value: '8', label: '8' },
                { value: '12', label: '12' },
                { value: '16', label: '16' },
              ]}
              value={String(rows)}
              onChange={(v) => setRows(Number(v) as PlinkoRows)}
              size="sm"
            />
          </div>
        </BetControls>
      }
    />
  )
}

function Board({
  rows,
  balls,
  table,
  cardHits,
  hits,
}: {
  rows: PlinkoRows
  balls: Ball[]
  table: number[]
  cardHits: CardHit[]
  hits: PegHit[]
}) {
  const [, force] = useState(0)
  const frame = useRef(0)

  useEffect(() => {
    if (balls.length === 0) return
    const loop = () => {
      force((n) => n + 1)
      frame.current = requestAnimationFrame(loop)
    }
    frame.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame.current)
  }, [balls.length])

  const pegs = useMemo(() => {
    const list: { key: string; x: number; y: number }[] = []
    for (let row = 1; row <= rows; row++) {
      for (let j = 0; j <= row; j++) {
        list.push({
          key: `${row}:${j}`,
          x: 50 + ((2 * j - row) * 50) / (rows + 1),
          y: (row / (rows + 1)) * 94 + 1,
        })
      }
    }
    return list
  }, [rows])

  const hitMap = useMemo(() => {
    const map = new Map<string, number>()
    for (const h of hits) map.set(h.key, h.at)
    return map
  }, [hits])

  const activeByIndex = useMemo(() => {
    const map = new Map<number, CardHit>()
    for (const h of cardHits) {
      const prev = map.get(h.index)
      if (!prev || h.at >= prev.at) map.set(h.index, h)
    }
    return map
  }, [cardHits])

  const pegSize = rows >= 16 ? 11 : rows >= 12 ? 13 : 15
  const ballSize = rows >= 16 ? 18 : rows >= 12 ? 20 : 22

  const positionOf = useCallback(
    (ball: Ball, atProgress?: number) => {
      const elapsed = performance.now() - ball.startedAt
      const progress =
        atProgress ??
        (ball.durationMs <= 0 ? 1 : Math.min(1, elapsed / ball.durationMs))
      const step = progress * rows
      const index = Math.min(rows, Math.floor(step))
      const within = Math.min(1, step - Math.floor(step))

      const rightsAt = (k: number) => ball.path.slice(0, k).reduce((a, b) => a + b, 0)
      const xAt = (k: number) => 50 + ((2 * rightsAt(k) - k) * 50) / (rows + 1)
      const yAt = (k: number) => (k / (rows + 1)) * 94 + 1

      // Ease into the card row so the chip visibly strikes the payout tile.
      if (progress >= 1) {
        return { x: xAt(rows), y: yAt(rows) + 4, scale: 0.85, squash: 0.72 }
      }

      const fromX = xAt(Math.min(index, rows))
      const toX = xAt(Math.min(index + 1, rows))
      const ease = (1 - Math.cos(within * Math.PI)) / 2
      const x = fromX + (toX - fromX) * ease

      const fromY = yAt(Math.min(index, rows))
      const toY = yAt(Math.min(index + 1, rows))
      const bounce = -Math.sin(within * Math.PI) * (1.15 + 10 / rows)
      let y = fromY + (toY - fromY) * within + bounce

      // Final 8% of the drop: dive into the card under the last peg.
      if (progress > 0.92) {
        const dive = (progress - 0.92) / 0.08
        y += dive * 3.5
      }

      const squash = 1 - Math.sin(within * Math.PI) * 0.08
      const scale = 0.94 + Math.sin(within * Math.PI) * 0.1

      return { x, y, scale, squash }
    },
    [rows],
  )

  const trailOf = useCallback(
    (ball: Ball) => {
      if (ball.durationMs <= 0) return []
      const elapsed = performance.now() - ball.startedAt
      const progress = Math.min(1, elapsed / ball.durationMs)
      return [0.045, 0.09, 0.14]
        .map((back) => {
          const p = progress - back
          if (p <= 0) return null
          return positionOf(ball, p)
        })
        .filter(Boolean) as { x: number; y: number; scale: number; squash: number }[]
    },
    [positionOf],
  )

  return (
    <div className="relative flex h-full min-h-[26rem] w-full items-center justify-center overflow-hidden">
      {/* Full-bleed stage art only — gameplay stays centered below. */}
      <img
        src={ASSETS.bg}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        draggable={false}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b0a16]/25 via-transparent to-[#0b0a16]/75" />

      {/* Centered upright triangle + cards */}
      <div className="relative z-[1] flex w-full max-w-xl flex-col px-3 pt-8 pb-2 sm:px-4 sm:pb-3">
        <div className="relative aspect-[4/2.55] w-full">
          <div
            className="pointer-events-none absolute inset-x-[8%] top-[1%] bottom-[2%] opacity-45"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,61,138,0.12) 0%, rgba(255,61,138,0.04) 48%, transparent 100%)',
              clipPath: 'polygon(50% 0%, 100% 100%, 0% 100%)',
            }}
            aria-hidden
          />

          {pegs.map((peg) => {
            const hitAt = hitMap.get(peg.key)
            const lit = hitAt !== undefined && performance.now() - hitAt < 220
            return (
              <img
                key={peg.key}
                src={ASSETS.peg}
                alt=""
                className={cn(
                  'pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 object-contain transition-transform duration-150',
                  lit && 'plinko-peg-hit z-[1] scale-150 brightness-125',
                )}
                style={{
                  left: `${peg.x}%`,
                  top: `${peg.y}%`,
                  width: pegSize,
                  height: pegSize,
                  filter: lit
                    ? 'drop-shadow(0 0 8px rgba(255,180,220,0.95))'
                    : 'drop-shadow(0 1px 2px rgba(0,0,0,0.45))',
                }}
                draggable={false}
              />
            )
          })}

          {balls.map((ball) => {
            const { x, y, scale, squash } = positionOf(ball)
            const trail = trailOf(ball)
            return (
              <span key={ball.id} className="contents">
                {trail.map((t, i) => (
                  <img
                    key={`${ball.id}-trail-${i}`}
                    src={ASSETS.ball}
                    alt=""
                    className="pointer-events-none absolute object-contain"
                    style={{
                      left: `${t.x}%`,
                      top: `${t.y}%`,
                      width: ballSize - i * 3,
                      height: ballSize - i * 3,
                      opacity: 0.3 - i * 0.08,
                      transform: 'translate(-50%, -50%)',
                      filter: 'blur(1px)',
                    }}
                    draggable={false}
                  />
                ))}
                <img
                  src={ASSETS.ball}
                  alt=""
                  className="pointer-events-none absolute z-[2] object-contain"
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                    width: ballSize,
                    height: ballSize,
                    transform: `translate(-50%, -50%) scale(${scale}, ${squash})`,
                    filter: 'drop-shadow(0 0 12px rgba(255,61,138,0.65))',
                  }}
                  draggable={false}
                />
              </span>
            )
          })}
        </div>

        {/* Payout cards — aligned to the triangle base */}
        <div className="relative z-[2] -mt-4 flex items-end gap-[3px] sm:-mt-5 sm:gap-1">
          {table.map((multiplier, i) => {
            const hit = activeByIndex.get(i)
            const active = Boolean(hit)
            const hot = multiplier >= 10
            const winHit = Boolean(hit?.won && hit.multiplier >= 1)
            const bigHit = Boolean(hit && hit.multiplier >= 10)
            const neighbor =
              !active &&
              (activeByIndex.has(i - 1) || activeByIndex.has(i + 1))

            return (
              <div
                key={i}
                className={cn(
                  'relative flex-1',
                  active && (bigHit ? 'plinko-card-slam-big' : 'plinko-card-slam'),
                  neighbor && 'plinko-card-nudge',
                )}
              >
                <div
                  className={cn(
                    'plinko-card relative mx-auto flex h-8 w-full max-w-[44px] items-center justify-center overflow-hidden rounded-[7px] sm:h-9 sm:rounded-lg',
                    active && 'z-[2]',
                  )}
                  style={{
                    background: cardGradient(i, table.length),
                    boxShadow: active
                      ? `0 0 0 2px rgba(255,255,255,0.55), 0 10px 24px ${hot ? 'rgba(255,70,50,0.55)' : 'rgba(255,180,60,0.4)'}, inset 0 1px 0 rgba(255,255,255,0.55)`
                      : '0 2px 0 rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.45), inset 0 -2px 4px rgba(0,0,0,0.18)',
                  }}
                >
                  <span
                    className="pointer-events-none absolute inset-x-0 top-0 h-1/2 opacity-50"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.08) 70%, transparent 100%)',
                    }}
                    aria-hidden
                  />
                  <span
                    className={cn(
                      'tabular relative z-[1] text-[10px] font-black tracking-tight text-black sm:text-xs',
                      active && 'plinko-card-label-pop',
                    )}
                  >
                    {formatCardMult(multiplier)}
                  </span>

                  {active && (
                    <>
                      <span className="plinko-card-sheen pointer-events-none absolute inset-0" aria-hidden />
                      <span className="plinko-card-ring pointer-events-none absolute -inset-1 rounded-[10px]" aria-hidden />
                      <img
                        src={ASSETS.spark}
                        alt=""
                        className="plinko-card-spark pointer-events-none absolute left-1/2 top-1/2 z-[3] w-[220%] max-w-none -translate-x-1/2 -translate-y-1/2 object-contain"
                        style={{ mixBlendMode: 'screen' }}
                        draggable={false}
                      />
                      <span
                        className={cn(
                          'plinko-card-float tabular pointer-events-none absolute left-1/2 top-0 z-[4] -translate-x-1/2 text-sm font-black',
                          winHit ? 'text-[#FFE08A]' : 'text-white/90',
                        )}
                        style={{
                          textShadow: winHit
                            ? '0 0 12px rgba(255,200,80,0.9), 0 2px 4px rgba(0,0,0,0.65)'
                            : '0 0 10px rgba(255,255,255,0.45), 0 2px 4px rgba(0,0,0,0.65)',
                        }}
                      >
                        {formatCardMult(hit!.multiplier)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function formatCardMult(multiplier: number): string {
  if (Number.isInteger(multiplier)) return `${multiplier}×`
  return `${multiplier}×`
}

/** Warm outer jackpots → cool/yellow center, matching classic Plinko cards. */
function cardGradient(index: number, total: number): string {
  const center = (total - 1) / 2
  const distance = Math.abs(index - center) / Math.max(center, 1)
  const hue = 8 + (1 - distance) * 46
  const lightTop = 58 + (1 - distance) * 8
  const lightBot = 42 + (1 - distance) * 8
  return `linear-gradient(180deg, hsl(${hue} 94% ${lightTop}%) 0%, hsl(${hue} 92% ${lightBot}%) 100%)`
}
