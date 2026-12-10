'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

/**
 * Shape of a draw as `/api/lottery` serialises it (`LotteryDrawView`).
 * Declared here rather than imported: `@/lib/lottery-engine` is `server-only`,
 * so the API response is the contract the client codes against.
 */
export interface LotteryDraw {
  id: string
  drawIndex: number
  status: 'open' | 'drawn'
  /** Epoch ms — only ever formatted inside an effect, never during render. */
  drawsAt: number
  drawnAt: number | null
  currency: string
  ticketPrice: string
  /** sha256(serverSeed), published before the first ticket was sold. */
  hash: string
  /** Revealed once the draw is made. */
  serverSeed: string | null
  winningNumbers: number[]
  ticketCount: number
}

/* -------------------------------------------------------------------------- */
/*  Shared lottery atoms — kept together so every surface renders a number,     */
/*  a hash and a timestamp the same way.                                        */
/* -------------------------------------------------------------------------- */

/** A drawn/picked number shaped as a glossy water drop. `tone` marks a hit on the player's own ticket. */
export function NumberChip({
  value,
  tone = 'brand',
  className,
}: {
  value: number
  tone?: 'brand' | 'muted'
  className?: string
}) {
  return (
    <span
      className={cn(
        'relative inline-flex size-8 shrink-0 -rotate-45 items-center justify-center rounded-b-full rounded-tl-full rounded-tr-none border text-xs font-extrabold',
        tone === 'brand'
          ? 'border-[#7ce6ff] bg-[radial-gradient(circle_at_30%_30%,#67e8f9_0%,#00bae6_50%,#0284c7_100%)] text-white shadow-[0_4px_12px_rgba(0,186,230,0.4),inset_0_1px_3px_rgba(255,255,255,0.5)]'
          : 'border-white/10 bg-[#15253d] text-[#94a3b8]',
        className,
      )}
    >
      <span className="tabular rotate-45">{value}</span>
    </span>
  )
}

/** 64 hex characters is unreadable; the ends are what people spot-check. */
export function truncateHash(hash: string): string {
  return hash.length <= 20 ? hash : `${hash.slice(0, 10)}…${hash.slice(-8)}`
}

/**
 * Relative time from an explicit `now`. Taking the clock as an argument is the
 * point: callers hold `now` in state and refresh it in an effect, so nothing
 * here reads `Date.now()` while rendering.
 */
export function formatAgo(timestamp: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000))
  if (seconds < 60) return `${seconds}s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

/** Clock that only starts after mount, so the first paint matches the server's. */
export function useClock(intervalMs = 30_000): number | null {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/* -------------------------------------------------------------------------- */

export function DrawHistory({ draws }: { draws: LotteryDraw[] }) {
  const now = useClock()

  return (
    <section className="panel p-4">
      <header className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Past draws</h2>
        <p className="text-xs text-faint">Seed revealed with every result</p>
      </header>

      {draws.length === 0 ? (
        <p className="py-6 text-center text-xs text-faint">
          No draws have been made yet — the first result lands when the countdown ends.
        </p>
      ) : (
        <ul className="divide-y divide-line-soft/60">
          {draws.map((draw) => (
            <li
              key={draw.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-28">
                <p className="tabular text-sm font-semibold">Draw #{draw.drawIndex}</p>
                <p className="text-xs text-faint">
                  {draw.drawnAt !== null && now !== null ? formatAgo(draw.drawnAt, now) : '—'}
                  {` · ${draw.ticketCount} ticket${draw.ticketCount === 1 ? '' : 's'}`}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {draw.winningNumbers.map((value) => (
                  <NumberChip key={value} value={value} />
                ))}
              </div>

              <p
                className="w-full font-mono text-[11px] text-faint sm:w-auto"
                title={draw.serverSeed ?? draw.hash}
              >
                {draw.serverSeed ? `seed ${truncateHash(draw.serverSeed)}` : truncateHash(draw.hash)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
