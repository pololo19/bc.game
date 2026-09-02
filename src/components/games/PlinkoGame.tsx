'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame, HistoryChip } from './GameFrame'
import { Tabs } from '@/components/ui/Tabs'
import { useBet } from './useBet'
import { PLINKO_TABLES, type PlinkoRisk, type PlinkoRows } from '@/lib/games/plinko'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

interface Ball {
  id: number
  path: number[]
  bucket: number
  startedAt: number
}

const DROP_MS = 1400

export function PlinkoGame() {
  const currency = useSession((s) => s.currency)
  const { bet, busy } = useBet()

  const [wager, setWager] = useState('1')
  const [rows, setRows] = useState<PlinkoRows>(16)
  const [risk, setRisk] = useState<PlinkoRisk>('medium')
  const [balls, setBalls] = useState<Ball[]>([])
  const [history, setHistory] = useState<{ multiplier: number; won: boolean }[]>([])
  const [flash, setFlash] = useState<number | null>(null)
  const nextBallId = useRef(1)

  const table = PLINKO_TABLES[rows][risk]

  async function play() {
    const response = await bet({ game: 'plinko', currency, wager, rows, risk })
    if (!response) return

    const ball: Ball = {
      id: nextBallId.current++,
      path: response.outcome.path as number[],
      bucket: response.outcome.bucket as number,
      startedAt: performance.now(),
    }
    setBalls((prev) => [...prev, ball])

    // The result is already settled server-side; the animation is presentation
    // only, so the history chip lands when the ball visually arrives.
    window.setTimeout(() => {
      setBalls((prev) => prev.filter((b) => b.id !== ball.id))
      setFlash(ball.bucket)
      window.setTimeout(() => setFlash(null), 300)
      setHistory((h) => [{ multiplier: response.multiplier, won: response.won }, ...h].slice(0, 12))
    }, DROP_MS)
  }

  return (
    <GameFrame
      history={history.map((h, i) => (
        <HistoryChip key={i} value={`${h.multiplier}×`} won={h.won} />
      ))}
      board={<Board rows={rows} balls={balls} table={table} flash={flash} />}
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
  flash,
}: {
  rows: PlinkoRows
  balls: Ball[]
  table: number[]
  flash: number | null
}) {
  const [, force] = useState(0)
  const frame = useRef<number>(0)

  // One rAF loop for every ball in flight, stopped whenever the board is idle.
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
    const list: { x: number; y: number }[] = []
    for (let row = 1; row <= rows; row++) {
      for (let j = 0; j <= row; j++) {
        list.push({ x: 50 + ((2 * j - row) * 50) / (rows + 1), y: (row / (rows + 1)) * 88 })
      }
    }
    return list
  }, [rows])

  const positionOf = useCallback(
    (ball: Ball) => {
      const elapsed = performance.now() - ball.startedAt
      const progress = Math.min(1, elapsed / DROP_MS)
      const step = progress * rows
      const index = Math.floor(step)
      const within = step - index

      const rightsAt = (k: number) => ball.path.slice(0, k).reduce((a, b) => a + b, 0)
      const xAt = (k: number) => 50 + ((2 * rightsAt(k) - k) * 50) / (rows + 1)

      const from = xAt(Math.min(index, rows))
      const to = xAt(Math.min(index + 1, rows))
      // Ease the horizontal hop so the ball looks like it bounces off a peg.
      const x = from + (to - from) * (1 - Math.cos(within * Math.PI)) / 2
      const y = (Math.min(step, rows) / (rows + 1)) * 88

      return { x, y }
    },
    [rows],
  )

  return (
    <div className="w-full max-w-xl">
      <div className="relative aspect-[4/3.4] w-full">
        {pegs.map((peg, i) => (
          <span
            key={i}
            className="absolute size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-muted/50"
            style={{ left: `${peg.x}%`, top: `${peg.y}%` }}
            aria-hidden
          />
        ))}

        {balls.map((ball) => {
          const { x, y } = positionOf(ball)
          return (
            <span
              key={ball.id}
              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold shadow-[0_0_12px_2px_rgba(246,201,69,0.6)]"
              style={{ left: `${x}%`, top: `${y}%` }}
              aria-hidden
            />
          )
        })}
      </div>

      <div className="flex gap-0.5">
        {table.map((multiplier, i) => (
          <div
            key={i}
            className={cn(
              'tabular flex-1 rounded-md py-1.5 text-center text-[10px] font-bold text-black transition-transform sm:text-xs',
              flash === i && 'scale-110',
            )}
            style={{ background: bucketColor(i, table.length) }}
          >
            {multiplier}×
          </div>
        ))}
      </div>
    </div>
  )
}

/** Warm in the high-paying outer buckets, cool through the middle. */
function bucketColor(index: number, total: number): string {
  const center = (total - 1) / 2
  const distance = Math.abs(index - center) / center
  const hue = 8 + (1 - distance) * 44 // 8 = red, 52 = yellow
  const light = 50 + (1 - distance) * 10
  return `hsl(${hue} 92% ${light}%)`
}
