'use client'

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type RefObject,
} from 'react'
import { CRASH_BETTING_MS, rawMultiplierAt, timeToMultiplier } from '@/lib/games/crash'
import { cn } from '@/lib/utils'

/**
 * The plotted half of Crash: gridded chart, live exponential curve and the big
 * centre readout.
 *
 * Everything is derived from the `multiplier` prop — there is deliberately no
 * local wall-clock animation loop. The server's SSE stream is authoritative, so
 * elapsed time is recovered with `timeToMultiplier()` and the curve is sampled
 * back out of the game's own growth function. A local timer would drift away
 * from the number the server is settling bets against.
 */

/** One player cashing out, as drawn on the curve and then dropped off it. */
export interface CrashCashoutLabel {
  /** Stable per-cashout key. Also seeds the fall variant — see `hashId`. */
  id: string
  username: string
  multiplier: number
}

/**
 * THIS player's cash-out. Kept apart from `CrashCashoutLabel` because it is not
 * the same object at all: the crowd's cashouts are an ambient echo that drifts
 * off the curve and fades, while your own is a fact about the round that stays
 * pinned to the point you took, for as long as the round is on screen.
 */
export interface CrashOwnCashout {
  multiplier: number
  /** What the ticket returned, in display units. Omitted until it settles. */
  payout?: string | null
  currency?: string | null
}

interface CrashChartProps {
  phase: 'betting' | 'running' | 'crashed'
  multiplier: number
  crashPoint: number | null
  countdownMs: number
  /**
   * Recent cashouts, oldest first. Only the newest `MAX_CASHOUT_LABELS` are
   * drawn, so a 2,700-player round costs the same as a 20-player one.
   */
  cashouts?: CrashCashoutLabel[]
  /** The viewer's own cash-out, marked on the curve. Null until they take one. */
  myCashout?: CrashOwnCashout | null
}

/**
 * A straight-segment polyline through 140 samples of an exponential curve is
 * still visibly faceted right where it matters most: the leading edge, which
 * is also where the curve is steepest, so consecutive samples diverge from the
 * true arc the most right under the glowing head everyone is watching.
 *
 * This turns those segments into a smooth curve at near-zero cost: for each
 * interior point, draw a quadratic curve FROM the previous segment's midpoint
 * THROUGH that point TO the next segment's midpoint. The sampled points become
 * the curve's control points rather than its vertices, which is what removes
 * the kinks — a standard, cheap "smooth line" construction, not a fitted
 * spline, so it never extrapolates or overshoots past the samples it is given.
 *
 * The FINAL segment is a straight `L` to the last point on purpose: that point
 * is the exact `(headX, headY)` the leading-edge glow is drawn at, and a
 * smoothed approach would round the curve just short of it — a visible gap
 * between where the line ends and where the head sits.
 */
function smoothPath(points: readonly (readonly [number, number])[]): string {
  if (points.length === 0) return ''
  const [x0, y0] = points[0]
  let d = `M${x0.toFixed(2)} ${y0.toFixed(2)}`
  if (points.length === 1) return d

  for (let i = 1; i < points.length - 1; i++) {
    const [cx, cy] = points[i]
    const [nx, ny] = points[i + 1]
    const midX = (cx + nx) / 2
    const midY = (cy + ny) / 2
    d += `Q${cx.toFixed(2)} ${cy.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`
  }

  const [lx, ly] = points[points.length - 1]
  d += `L${lx.toFixed(2)} ${ly.toFixed(2)}`
  return d
}

/* ---------------------------------------------------------------- scales -- */

/**
 * Nice step ladder. Ticks are multiples of one of these, which keeps labels on
 * human values (1.2 / 1.4 …, then 2 / 3 / 4, then 10 / 20 / 50) instead of the
 * 3.7333x nonsense you get from dividing the raw range.
 */
const NICE_MULT_STEPS = [
  0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000,
]

const NICE_SECOND_STEPS = [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 300, 600]

/** Trim float fuzz from `k * step` (6 * 0.2 === 1.2000000000000002). */
function tidy(value: number): number {
  return Math.round(value * 1000) / 1000
}

/**
 * Multiplier gridlines strictly above the 1x baseline and up to `max`, using at
 * most `target` of them. Exported shape is an ascending list of real values.
 */
export function pickTicks(max: number, target = 5): number[] {
  const ceiling = Math.max(max, 1.2)
  for (const step of NICE_MULT_STEPS) {
    // First multiple of `step` that clears the 1x floor, last that fits.
    const first = Math.floor(1 / step + 1e-9) + 1
    const last = Math.floor(ceiling / step + 1e-9)
    if (last < first) continue
    if (last - first + 1 <= target) {
      const ticks: number[] = []
      for (let k = first; k <= last; k++) ticks.push(tidy(k * step))
      return ticks
    }
  }
  return [tidy(ceiling)]
}

/** Elapsed-second gridlines, always including 0s. */
function pickTimeTicks(maxSeconds: number, target = 5): number[] {
  for (const step of NICE_SECOND_STEPS) {
    const count = Math.floor(maxSeconds / step + 1e-9)
    if (count <= target) {
      const ticks: number[] = [0]
      for (let k = 1; k <= count; k++) ticks.push(tidy(k * step))
      return ticks
    }
  }
  return [0]
}

/** "1.2x" / "2x" / "50x" — no trailing zeros, no locale (SSR must match). */
function tickLabel(value: number): string {
  if (value >= 100) return `${value.toFixed(0)}x`
  if (value >= 10) return `${tidy(Math.round(value * 10) / 10)}x`
  return `${tidy(Math.round(value * 100) / 100)}x`
}

/* ------------------------------------------------------------- geometry -- */

const PAD_L = 46
const PAD_R = 18
const PAD_T = 22
const PAD_B = 26
const SAMPLES = 140

/** SSR size. Swapped for the measured box on the first client effect. */
const FALLBACK_SIZE = { w: 880, h: 400 }

function useMeasuredSize(ref: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState(FALLBACK_SIZE)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (!box) return
      setSize({ w: Math.max(240, Math.round(box.width)), h: Math.max(200, Math.round(box.height)) })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [ref])

  return size
}

/* ------------------------------------------------------ cashout labels -- */

/**
 * A player cashing out drops their name off the curve. The label is a DOM
 * overlay rather than SVG text: it needs `white-space: nowrap` on a proportional
 * font and a compositor-only transform, both of which are cheaper and simpler
 * outside the plot.
 */

/** Newest-kept cap. Twenty falling labels is already a busy screen. */
const MAX_CASHOUT_LABELS = 20

/** Down-and-left drift, in px, one per keyframe variant. */
const FALL_VECTORS: readonly (readonly [number, number])[] = [
  [-100, 260],
  [-120, 380],
  [-145, 250],
  [-170, 330],
  [-195, 400],
  [-220, 280],
  [-235, 360],
  [-250, 310],
]

/** Fall lengths in seconds, picked per label from its id. */
const FALL_DURATIONS = [6, 6.5, 7, 7.5, 8]

/**
 * FNV-1a over the label id. The variant and duration MUST be a pure function of
 * the id: the parent re-renders this chart on every stream tick, and a label
 * whose `animation-name` or `animation-duration` changed between renders would
 * restart its fall from the curve each time.
 */
function hashId(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * Scoped stylesheet for the labels. Inlined here rather than added to
 * globals.css because these keyframes exist for this component only.
 *
 * The reduced-motion block is load-bearing. globals.css already crushes every
 * animation to 0.01ms, which for a `forwards` fall would snap each label
 * straight to its end state — 250px away at opacity 0, i.e. invisible. Killing
 * `animation-name` outright instead leaves the label sitting on the curve.
 */
const CASHOUT_LABEL_CSS = [
  `.crash-cashout-label{position:absolute;display:flex;align-items:center;gap:4px;` +
    `margin:-2px 0 0 -2px;font-size:10px;line-height:1;white-space:nowrap;opacity:0.8;` +
    `animation-timing-function:ease-out;animation-fill-mode:forwards;animation-iteration-count:1}`,
  `.crash-cashout-dot{flex:none;width:4px;height:4px;border-radius:9999px;background:currentColor}`,
  ...FALL_VECTORS.map(
    ([dx, dy], i) =>
      `@keyframes crash-cashout-fall-${i}{` +
      `0%{transform:translate3d(0,0,0);opacity:0.8}` +
      `60%{opacity:0}` +
      `100%{transform:translate3d(${dx}px,${dy}px,0);opacity:0}}`,
  ),
  `@media (prefers-reduced-motion:reduce){.crash-cashout-label{` +
    `animation:none !important;transform:none !important;opacity:0.8}}`,
].join('\n')

/** Nothing to draw — a module-level constant so the memo dep stays stable. */
const NO_CASHOUTS: CrashCashoutLabel[] = []

interface PlacedLabel {
  id: string
  text: string
  x: number
  y: number
  variant: number
  duration: number
}

/* ---------------------------------------------------------------- chart -- */

export function CrashChart({
  phase,
  multiplier,
  crashPoint,
  countdownMs,
  cashouts = NO_CASHOUTS,
  myCashout = null,
}: CrashChartProps): ReactElement {
  const containerRef = useRef<HTMLDivElement>(null)
  const { w, h } = useMeasuredSize(containerRef)
  const gradientId = useId()

  const crashed = phase === 'crashed'
  const betting = phase === 'betting'

  const value = Math.max(1, crashed ? (crashPoint ?? multiplier) : multiplier)

  /*
   * The printed number floors rather than rounds, same as the server does:
   * `value` is now a continuous curve (see the parent's `useLiveMultiplier`),
   * so `toFixed(2)` would round a value like 1.435 up to "1.44" a few
   * milliseconds before the round has actually reached it. The curve and the
   * head dot still use the continuous `value` directly — only the digits
   * shown to the player are held back to what has genuinely been reached.
   */
  const displayValue = Math.floor(value * 100) / 100

  const x0 = PAD_L
  const x1 = Math.max(x0 + 40, w - PAD_R)
  const y0 = PAD_T
  const y1 = Math.max(y0 + 40, h - PAD_B)

  const plot = useMemo(() => {
    const elapsedMs = timeToMultiplier(value)

    // Both axes auto-range off the live value with a little headroom, so the
    // leading edge settles around 85% of the box however far the round runs.
    const yCeiling = Math.max(2, value * 1.15)
    const yTicks = pickTicks(yCeiling)
    const yMax = Math.max(yCeiling, yTicks[yTicks.length - 1] ?? yCeiling) * 1.015

    const xMaxMs = Math.max(8000, elapsedMs * 1.15)
    const xTicks = pickTimeTicks(xMaxMs / 1000)

    const sx = (ms: number) => x0 + (ms / xMaxMs) * (x1 - x0)
    const sy = (m: number) => y1 - ((m - 1) / (yMax - 1)) * (y1 - y0)

    // Sample the game's own curve rather than an invented easing, so the drawn
    // line and the printed number can never disagree. The UNROUNDED form is what
    // gets drawn: `multiplierAt` floors to 2dp, and at low multipliers those
    // steps are wide enough to read as a staircase. The head still lands exactly
    // on `value`, so the line ends where the readout says it does.
    const points: [number, number][] = []
    for (let i = 0; i <= SAMPLES; i++) {
      const t = (i / SAMPLES) * elapsedMs
      const m = i === SAMPLES ? value : rawMultiplierAt(t)
      points.push([sx(t), sy(m)])
    }

    const line = smoothPath(points)
    const headX = sx(elapsedMs)
    const headY = sy(value)
    const area = `${line}L${headX.toFixed(2)} ${y1}L${x0} ${y1}Z`

    return { yTicks, xTicks, sx, sy, line, area, headX, headY }
  }, [value, x0, x1, y0, y1])

  /**
   * Cashouts placed on the curve with the plot's OWN scales, so a label can
   * never drift off the line the player watched. Both axes auto-range every
   * tick, so these are recomputed with the plot — the label stays pinned to its
   * multiplier as the chart zooms out, while its fall animation runs on
   * untouched `transform`/`opacity` and is not interrupted.
   */
  const labels = useMemo<PlacedLabel[]>(() => {
    if (cashouts.length === 0) return []
    return cashouts.slice(-MAX_CASHOUT_LABELS).map((entry) => {
      const m = Math.max(1, entry.multiplier)
      const hash = hashId(entry.id)
      return {
        id: entry.id,
        text: `${entry.username} @${m.toFixed(2)}`,
        x: plot.sx(timeToMultiplier(m)),
        y: plot.sy(m),
        // Low bits choose the vector, higher bits the duration, so the two are
        // not locked to each other across ids.
        variant: hash % FALL_VECTORS.length,
        duration: FALL_DURATIONS[(hash >>> 3) % FALL_DURATIONS.length] ?? 7,
      }
    })
  }, [cashouts, plot])

  /**
   * The viewer's own cash-out, placed with the same scales as the curve, so the
   * dot sits ON the line at the multiplier they took rather than near it. Both
   * axes auto-range every tick, so this is recomputed with the plot and the
   * marker tracks its multiplier as the chart zooms out.
   *
   * The badge is clamped inside the plot box: a cash-out at 1.01x lands hard
   * against the left edge, and the root clips overflow.
   */
  const marker = useMemo(() => {
    if (!myCashout) return null
    const m = Math.max(1, myCashout.multiplier)
    const paid =
      myCashout.payout && myCashout.currency ? ` · ${myCashout.payout} ${myCashout.currency}` : ''
    const x = plot.sx(timeToMultiplier(m))
    return {
      x,
      y: plot.sy(m),
      badgeX: Math.min(Math.max(x, x0 + 26), x1 - 26),
      label: `${m.toFixed(2)}x${paid}`,
    }
  }, [myCashout, plot, x0, x1])

  const countdownSeconds = Math.max(0, countdownMs) / 1000
  const drained = Math.max(0, Math.min(1, countdownMs / CRASH_BETTING_MS))

  return (
    <div
      ref={containerRef}
      className="relative h-full min-h-[20rem] w-full overflow-hidden rounded-[var(--radius-card)]"
    >
      {/* Kept mounted whether or not anything is falling, so a label never
          renders for a frame before its keyframes exist. */}
      <style dangerouslySetInnerHTML={{ __html: CASHOUT_LABEL_CSS }} />

      <svg
        viewBox={`0 0 ${w} ${h}`}
        width={w}
        height={h}
        preserveAspectRatio="none"
        aria-hidden="true"
        className={cn(
          'absolute inset-0 h-full w-full',
          crashed ? 'text-danger' : 'text-brand',
          betting && 'text-faint',
        )}
      >
        <defs>
          {/* currentColor resolves against the <svg>, so one gradient serves
              both the running (brand) and crashed (danger) palettes. */}
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity={0.28} />
            <stop offset="100%" stopColor="currentColor" stopOpacity={0.01} />
          </linearGradient>
        </defs>

        {/* Y gridlines + multiplier labels */}
        {plot.yTicks.map((tick) => {
          const y = plot.sy(tick)
          return (
            <g key={`y-${tick}`}>
              <line
                x1={x0}
                y1={y}
                x2={x1}
                y2={y}
                stroke="var(--color-line)"
                strokeWidth={1}
                strokeDasharray="3 5"
                opacity={0.75}
              />
              <text
                x={x0 - 10}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                fill="var(--color-faint)"
                fontSize={11}
                fontFamily="var(--font-sans)"
              >
                {tickLabel(tick)}
              </text>
            </g>
          )
        })}

        {/* 1x baseline */}
        <line x1={x0} y1={y1} x2={x1} y2={y1} stroke="var(--color-line)" strokeWidth={1} />

        {/* X labels */}
        {plot.xTicks.map((seconds) => (
          <text
            key={`x-${seconds}`}
            x={plot.sx(seconds * 1000)}
            y={y1 + 16}
            textAnchor="middle"
            dominantBaseline="hanging"
            fill="var(--color-faint)"
            fontSize={11}
            fontFamily="var(--font-sans)"
          >
            {seconds}s
          </text>
        ))}

        {!betting && (
          <g>
            <path d={plot.area} fill={`url(#${gradientId})`} />
            <path
              d={plot.line}
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {/*
              The viewer's own cash-out, pinned to the curve. Explicitly brand
              rather than `currentColor`: the group turns danger on a crash, and
              a cash-out that landed stays green even when the round it was taken
              on busts a moment later. Drawn BEFORE the head so the live edge
              wins the overlap in the instant the two coincide.
            */}
            {marker && (
              <g>
                <circle cx={marker.x} cy={marker.y} r={10} fill="var(--color-brand)" opacity={0.16} />
                <circle
                  cx={marker.x}
                  cy={marker.y}
                  r={4}
                  fill="var(--color-brand)"
                  stroke="var(--color-panel)"
                  strokeWidth={2}
                />
              </g>
            )}

            {/* Glowing leading edge — stacked discs rather than an SVG filter,
                so it stays cheap at the stream's tick rate. */}
            <circle cx={plot.headX} cy={plot.headY} r={16} fill="currentColor" opacity={0.12} />
            <circle cx={plot.headX} cy={plot.headY} r={8} fill="currentColor" opacity={0.26} />
            <circle
              cx={plot.headX}
              cy={plot.headY}
              r={4.5}
              fill="currentColor"
              stroke="var(--color-panel)"
              strokeWidth={1.5}
            />
          </g>
        )}
      </svg>

      {/* Falling cashout labels. Decorative echo of the players list, so the
          whole layer is hidden from assistive tech and from the pointer; the
          root's `overflow-hidden` clips the fall. */}
      {labels.length > 0 && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {labels.map((label) => (
            <span
              key={label.id}
              className="crash-cashout-label text-muted/50"
              style={{
                left: `${label.x.toFixed(2)}px`,
                top: `${label.y.toFixed(2)}px`,
                animationName: `crash-cashout-fall-${label.variant}`,
                animationDuration: `${label.duration}s`,
              }}
            >
              <span className="crash-cashout-dot" />
              {label.text}
            </span>
          ))}
        </div>
      )}

      {/* The marker's badge. A DOM overlay for the same reason the falling
          labels are one: `white-space: nowrap` on a proportional font, and no
          SVG text metrics to fight. Sits above the dot, centred on it. */}
      {marker && !betting && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <span
            className="tabular absolute -translate-x-1/2 -translate-y-[190%] rounded-md border border-brand/30 bg-panel/90 px-1.5 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap text-brand"
            style={{ left: `${marker.badgeX.toFixed(2)}px`, top: `${marker.y.toFixed(2)}px` }}
          >
            {marker.label}
          </span>
        </div>
      )}

      {/* Centre readout */}
      <div className="pointer-events-none absolute inset-0 grid place-items-center px-4">
        {betting ? (
          <div className="w-full max-w-xs text-center">
            <p className="text-[11px] tracking-[0.2em] text-faint uppercase">Next round in</p>
            <p className="tabular mt-1 text-4xl font-black text-ink sm:text-5xl">
              {countdownSeconds.toFixed(1)}s
            </p>
            <div className="mt-4 h-1 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-brand"
                style={{ width: `${drained * 100}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="text-center">
            <p
              className={cn(
                'tabular text-6xl leading-none font-black sm:text-7xl',
                crashed ? 'text-danger' : 'text-brand',
              )}
            >
              {displayValue.toFixed(2)}x
            </p>
            {crashed && (
              <p className="animate-rise mt-3 text-sm font-semibold tracking-[0.25em] text-danger uppercase">
                Crashed
              </p>
            )}
          </div>
        )}
      </div>

      {/* Coarse phase announcement only — the multiplier itself updates far too
          often to put inside a live region. */}
      <p role="status" className="sr-only">
        {betting
          ? 'Betting open for the next round'
          : crashed
            ? `Round crashed at ${value.toFixed(2)}x`
            : 'Round in progress'}
        {marker && ` You cashed out at ${marker.label}.`}
      </p>

      <div className="absolute right-3 bottom-3 flex items-center gap-1.5 text-[10px] text-faint">
        <span>Network Status</span>
        <svg viewBox="0 0 13 10" className="h-2.5 w-3 text-brand" aria-hidden="true">
          <rect x="0" y="6" width="3" height="4" rx="1" fill="currentColor" />
          <rect x="5" y="3" width="3" height="7" rx="1" fill="currentColor" />
          <rect x="10" y="0" width="3" height="10" rx="1" fill="currentColor" />
        </svg>
      </div>
    </div>
  )
}
