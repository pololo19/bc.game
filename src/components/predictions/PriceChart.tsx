'use client'

import { useId, useMemo } from 'react'
import { cn } from '@/lib/utils'

/**
 * The live price path for one prediction round, drawn as inline SVG.
 *
 * The whole point of the picture is "is it above or below the locked open
 * price", so the chart is *centred* on that open price rather than fitted to
 * the data: the reference line always sits dead centre, and the band grows
 * symmetrically to whatever the round needs. A tick above the line is green, a
 * tick below it is red, split exactly at the crossing by two clip paths rather
 * than approximated per-segment.
 *
 * Prices here are SIMULATED — see the banner the page renders above this. The
 * component labels its own axis "simulated" too, so the chart cannot be
 * screenshotted out of context and mistaken for a real quote.
 */

export type ChartPhase = 'betting' | 'locked' | 'settled'

interface Props {
  /** The round's locked reference price. The chart is centred on this. */
  openPrice: number
  /** Revealed ticks, oldest first. Does not include the open. */
  ticks: number[]
  /** Ticks in a full round — fixes the x axis so the line grows left to right. */
  steps: number
  phase: ChartPhase
  symbol: string
  className?: string
}

/** Left/right breathing room in user units, so the end dot never clips. */
const PAD_X = 2
const SPAN_X = 100 - PAD_X * 2
/** The reference line is pinned to the vertical centre. */
const REF_Y = 50
/** Narrowest half-band, as a fraction of the open — keeps a flat round readable. */
const MIN_HALF_BAND = 0.0012
/** Headroom beyond the furthest tick so the line never touches the frame. */
const BAND_SLACK = 1.18

/**
 * Locale-independent price formatting. `toLocaleString` would render
 * differently on the server than in the browser and trip hydration.
 */
export function formatPrice(value: number): string {
  const abs = Math.abs(value)
  const decimals = abs >= 1000 ? 2 : abs >= 100 ? 3 : abs >= 1 ? 4 : 6
  const fixed = value.toFixed(decimals)
  const negative = fixed.startsWith('-')
  const [whole = '0', fraction = ''] = (negative ? fixed.slice(1) : fixed).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}${grouped}${fraction ? `.${fraction}` : ''}`
}

/** Signed move from the open, in percent. Cosmetic only — no balance touches this. */
export function formatMove(price: number, openPrice: number): string {
  if (!Number.isFinite(openPrice) || openPrice === 0) return '0.000%'
  const move = ((price - openPrice) / openPrice) * 100
  const sign = move > 0 ? '+' : move < 0 ? '−' : ''
  return `${sign}${Math.abs(move).toFixed(3)}%`
}

export function PriceChart({ openPrice, ticks, steps, phase, symbol, className }: Props) {
  // useId can contain characters that are awkward inside url(#…); strip them.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const aboveId = `above-${uid}`
  const belowId = `below-${uid}`

  const geometry = useMemo(() => {
    const series = [openPrice, ...ticks]
    const base = Math.abs(openPrice) || 1

    let extent = base * MIN_HALF_BAND
    for (const value of series) {
      extent = Math.max(extent, Math.abs(value - openPrice) * BAND_SLACK)
    }

    const hi = openPrice + extent
    const lo = openPrice - extent
    const denominator = Math.max(1, steps)

    const points = series.map((value, index) => ({
      x: PAD_X + (Math.min(index, denominator) / denominator) * SPAN_X,
      y: ((hi - value) / (hi - lo)) * 100,
    }))

    const line = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(3)} ${p.y.toFixed(3)}`)
      .join(' ')

    const first = points[0]
    const last = points[points.length - 1]
    // Fill between the line and the reference line, so the shaded area itself
    // reads as "how far up" or "how far down" this round has travelled.
    const area = `${line} L ${last.x.toFixed(3)} ${REF_Y} L ${first.x.toFixed(3)} ${REF_Y} Z`

    return { hi, lo, line, area, last, price: series[series.length - 1] }
  }, [openPrice, ticks, steps])

  const { hi, lo, line, area, last, price } = geometry
  const direction = price > openPrice ? 'up' : price < openPrice ? 'down' : 'flat'
  const hasPath = ticks.length > 0

  return (
    <div className={cn('w-full', className)}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{symbol}</span>
          {/* Persistent, in-frame honesty label — never a tooltip. */}
          <span className="rounded-full bg-elevated px-2 py-0.5 text-[10px] font-bold tracking-wide text-muted uppercase">
            Simulated feed
          </span>
        </div>
        <div className="text-right">
          <p
            className={cn(
              'tabular text-2xl leading-none font-bold',
              direction === 'up' ? 'text-brand' : direction === 'down' ? 'text-danger' : 'text-ink',
            )}
          >
            {formatPrice(price)}
          </p>
          <p
            className={cn(
              'tabular mt-1 text-xs',
              direction === 'up' ? 'text-brand' : direction === 'down' ? 'text-danger' : 'text-faint',
            )}
          >
            {formatMove(price, openPrice)} vs open
          </p>
        </div>
      </div>

      <div className="flex h-56 w-full sm:h-72">
        <div className="relative min-w-0 flex-1">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
            role="img"
            aria-label={`Simulated ${symbol} price path, currently ${formatPrice(price)}, ${formatMove(
              price,
              openPrice,
            )} against the round's open price`}
          >
            <defs>
              <clipPath id={aboveId}>
                <rect x="0" y="0" width="100" height={REF_Y} />
              </clipPath>
              <clipPath id={belowId}>
                <rect x="0" y={REF_Y} width="100" height={100 - REF_Y} />
              </clipPath>
            </defs>

            {/* Reference: the price this round is judged against. */}
            <line
              x1="0"
              y1={REF_Y}
              x2="100"
              y2={REF_Y}
              stroke="var(--color-faint)"
              strokeWidth={1}
              strokeDasharray="4 4"
              vectorEffect="non-scaling-stroke"
            />

            {hasPath && (
              <>
                <g clipPath={`url(#${aboveId})`}>
                  <path d={area} fill="var(--color-brand)" fillOpacity={0.16} />
                  <path
                    d={line}
                    fill="none"
                    stroke="var(--color-brand)"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
                <g clipPath={`url(#${belowId})`}>
                  <path d={area} fill="var(--color-danger)" fillOpacity={0.16} />
                  <path
                    d={line}
                    fill="none"
                    stroke="var(--color-danger)"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              </>
            )}
          </svg>

          {hasPath && (
            // Positioned with CSS, not as an SVG circle: preserveAspectRatio
            // is 'none', which would squash a circle into an ellipse.
            <span
              className={cn(
                'pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-panel',
                direction === 'up' ? 'bg-brand' : direction === 'down' ? 'bg-danger' : 'bg-muted',
                // The pulse keyframes are brand-tinted, so it only reads right
                // on a green or neutral dot.
                phase === 'locked' && direction !== 'down' && 'animate-pulse-ring',
              )}
              style={{ left: `${last.x}%`, top: `${last.y}%` }}
              aria-hidden
            />
          )}

          {!hasPath && (
            <p className="absolute inset-x-0 top-[calc(50%-2.25rem)] text-center text-xs text-faint">
              {phase === 'betting'
                ? 'Price is quoted flat until the round locks'
                : 'Waiting for the first tick…'}
            </p>
          )}
        </div>

        {/* Value gutter — kept outside the plot so labels never sit on the line. */}
        <div className="relative w-20 shrink-0 border-l border-line-soft/60 pl-2">
          <span className="tabular absolute top-0 left-2 text-[10px] text-faint">
            {formatPrice(hi)}
          </span>
          <span className="absolute top-1/2 left-2 -translate-y-1/2">
            <span className="block text-[9px] font-bold tracking-wide text-muted uppercase">
              Open
            </span>
            <span className="tabular block text-[11px] font-semibold text-ink">
              {formatPrice(openPrice)}
            </span>
          </span>
          <span className="tabular absolute bottom-0 left-2 text-[10px] text-faint">
            {formatPrice(lo)}
          </span>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-3 pr-20 text-[10px] text-faint">
        <span>Round open</span>
        <span className="tabular">
          {Math.min(ticks.length, steps)} / {steps} ticks
        </span>
        <span>Round close</span>
      </div>
    </div>
  )
}
