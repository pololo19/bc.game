'use client'

import { useEffect, useRef, useState } from 'react'
import { Timer } from 'lucide-react'
import { cn } from '@/lib/utils'

const PAD = { l: 10, r: 78, t: 22, b: 22 } as const

/**
 * BC.Game Trade–style Up & Down chart.
 *
 * Liquid gold stroke over green/red halves: tip eases with frame-rate–independent
 * EMA, X advances on wall-clock round progress, and the path is a Catmull-Rom
 * spline through a lightly smoothed trail so micro-volatility never looks stepped.
 */

export type ChartPhase = 'betting' | 'locked' | 'settled'

interface Props {
  openPrice: number
  ticks: number[]
  /** Latest server print — may update even when ticks array identity stalls. */
  price?: number
  steps: number
  phase: ChartPhase
  symbol: string
  /** Stable round identity — trail resets only when this changes. */
  roundId?: string
  /** Server deadline for the current phase (ms epoch). */
  phaseEndsAt?: number
  bettingMs?: number
  lockedMs?: number
  className?: string
}

/** Quiet-market floor — tight enough that small BTC ticks still breathe. */
const MIN_HALF_BAND = 0.00012
/** Headroom above the hottest print so the tip never kisses the rim. */
const BAND_PAD = 1.28
/** Zoom-out / zoom-in rates (1/s). BC expands fast, settles back slowly. */
const ZOOM_OUT_LAMBDA = 14
const ZOOM_IN_LAMBDA = 2.4
/** Dense trail — keep enough points for a continuous ribbon. */
const TRAIL_CAP = 1200
/** Tip chase speed — silk but always moving toward the live print. */
const TIP_LAMBDA = 8.5
/** Soften trail Y before stroke (0 = raw, 1 = flat). Keep low so motion stays alive. */
const PATH_SMOOTH = 0.28
/** Chaikin corner-cutting passes on the stroke path. */
const CHAIKIN_PASSES = 1
/** Extra Y-axis guide ticks between open and the rim (each side). */
const AXIS_SIDE_TICKS = 2
/** Min progress delta between trail samples — still dense at 60fps. */
const MIN_SAMPLE_DX = 0.00004

export function formatPrice(value: number): string {
  const abs = Math.abs(value)
  const decimals = abs >= 1000 ? 2 : abs >= 100 ? 3 : abs >= 1 ? 4 : 6
  const fixed = value.toFixed(decimals)
  const negative = fixed.startsWith('-')
  const [whole = '0', fraction = ''] = (negative ? fixed.slice(1) : fixed).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}${grouped}${fraction ? `.${fraction}` : ''}`
}

export function formatMove(price: number, openPrice: number): string {
  if (!Number.isFinite(openPrice) || openPrice === 0) return '0.000%'
  const move = ((price - openPrice) / openPrice) * 100
  const sign = move > 0 ? '+' : move < 0 ? '−' : ''
  return `${sign}${Math.abs(move).toFixed(3)}%`
}

type TrailPt = { x: number; y: number }

export function PriceChart({
  openPrice,
  ticks,
  price,
  steps,
  phase,
  symbol,
  roundId,
  phaseEndsAt = 0,
  bettingMs = 8_000,
  lockedMs = 10_000,
  className,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const liveBadgeRef = useRef<HTMLDivElement>(null)
  const startBadgeRef = useRef<HTMLDivElement>(null)
  const tipDotRef = useRef<HTMLSpanElement>(null)
  const countMarkRef = useRef<HTMLDivElement>(null)
  const finishMarkRef = useRef<HTMLDivElement>(null)

  const targetRef = useRef(openPrice)
  const displayRef = useRef(openPrice)
  const velocityRef = useRef(0)
  const trailRef = useRef<TrailPt[]>([{ x: 0, y: openPrice }])
  const progressRef = useRef(0)
  const sizeRef = useRef({ w: 0, h: 0 })
  const openRef = useRef(openPrice)
  const stepsRef = useRef(steps)
  const phaseRef = useRef(phase)
  const ticksLenRef = useRef(0)
  const roundKeyRef = useRef(`${openPrice}:${phaseEndsAt}`)
  const timingRef = useRef({ phaseEndsAt, bettingMs, lockedMs })
  const lastFrameRef = useRef(0)
  /** Smoothed half-band around open — drives the live Y scale. */
  const extentRef = useRef(Math.abs(openPrice) * MIN_HALF_BAND || 1)
  const [liveLabel, setLiveLabel] = useState(formatPrice(openPrice))
  const startLabel = formatPrice(openPrice)

  useEffect(() => {
    openRef.current = openPrice
    stepsRef.current = Math.max(1, steps)
    phaseRef.current = phase
    timingRef.current = { phaseEndsAt, bettingMs, lockedMs }

    const nextTarget =
      (typeof price === 'number' && price > 0
        ? price
        : ticks.length > 0
          ? ticks[ticks.length - 1]!
          : openPrice) || openPrice
    targetRef.current = nextTarget

    // New round only — never wipe the trail on betting→locked (phaseEndsAt changes).
    const roundKey = roundId || String(openPrice)
    const ticksReset = ticks.length < ticksLenRef.current
    if (roundKeyRef.current !== roundKey || ticksReset) {
      roundKeyRef.current = roundKey
      displayRef.current = openPrice
      targetRef.current = nextTarget > 0 ? nextTarget : openPrice
      velocityRef.current = 0
      trailRef.current = [{ x: 0, y: openPrice }]
      progressRef.current = 0
      extentRef.current = Math.abs(openPrice) * MIN_HALF_BAND || 1
      setLiveLabel(formatPrice(openPrice))
    }
    ticksLenRef.current = ticks.length
  }, [openPrice, ticks, price, steps, phase, roundId, phaseEndsAt, bettingMs, lockedMs])

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect
      if (!cr) return
      sizeRef.current = {
        w: Math.max(1, Math.floor(cr.width)),
        h: Math.max(1, Math.floor(cr.height)),
      }
    })
    ro.observe(el)
    sizeRef.current = {
      w: Math.max(1, Math.floor(el.clientWidth)),
      h: Math.max(1, Math.floor(el.clientHeight)),
    }
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    let raf = 0
    let lastLabel = ''
    lastFrameRef.current = performance.now()

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000))
      lastFrameRef.current = now

      const { w, h } = sizeRef.current
      const canvas = canvasRef.current
      if (canvas && w > 2 && h > 2) {
        const open = openRef.current
        const target = targetRef.current
        const live = phaseRef.current === 'betting' || phaseRef.current === 'locked'

        // Critically-ish damped chase: EMA + leftover velocity so the tip
        // never freezes between SSE prints.
        const alpha = 1 - Math.exp(-TIP_LAMBDA * dt)
        const err = target - displayRef.current
        velocityRef.current = velocityRef.current * Math.exp(-6 * dt) + err * alpha
        let display = displayRef.current + velocityRef.current
        // Pull hard into the print so we don't overshoot forever.
        display = display + (target - display) * (alpha * 0.55)
        displayRef.current = display

        // Wall-clock X — continuous even when the SSE cadence hiccups.
        const goal = roundProgress(phaseRef.current, timingRef.current, ticksLenRef.current, stepsRef.current)
        if (live) {
          // Snap-follow the clock with a tiny ease so phase flips don't teleport.
          progressRef.current += (goal - progressRef.current) * Math.min(1, 1 - Math.exp(-18 * dt))
          // Never let X stall mid-round while the clock is still running.
          if (goal > progressRef.current) {
            progressRef.current = Math.min(goal, progressRef.current + dt * 0.35)
          }
        } else {
          progressRef.current += (goal - progressRef.current) * Math.min(1, alpha * 2)
        }

        const x = Math.min(1, Math.max(progressRef.current, trailRef.current[trailRef.current.length - 1]?.x ?? 0))
        progressRef.current = x
        const trail = trailRef.current
        const last = trail[trail.length - 1]!

        // Always lay a continuous sample while live — never pause the ribbon.
        if (live || x > last.x + MIN_SAMPLE_DX) {
          if (x >= last.x - 1e-9) {
            // Bridge large X gaps with intermediates so reconnects stay smooth.
            const gap = x - last.x
            if (gap > 0.008) {
              const stepsN = Math.min(12, Math.ceil(gap / 0.004))
              for (let i = 1; i < stepsN; i++) {
                const t = i / stepsN
                trail.push({
                  x: last.x + gap * t,
                  y: last.y + (display - last.y) * t,
                })
              }
            }
            trail.push({ x, y: display })
            if (trail.length > TRAIL_CAP) trailRef.current = resampleTrail(trail, TRAIL_CAP)
          } else {
            last.y = display
          }
        } else {
          last.y = display
          last.x = Math.max(last.x, x)
        }

        // Auto Y-scale: expand instantly on spikes, ease back in when quiet.
        const want = targetExtent(open, trailRef.current, display)
        const zoomLambda = want > extentRef.current ? ZOOM_OUT_LAMBDA : ZOOM_IN_LAMBDA
        const zoomAlpha = 1 - Math.exp(-zoomLambda * dt)
        extentRef.current += (want - extentRef.current) * zoomAlpha
        const hi = open + extentRef.current
        const lo = open - extentRef.current

        const timing = timingRef.current
        const totalMs = Math.max(1, timing.bettingMs + timing.lockedMs)
        const countAt = timing.bettingMs / totalMs
        const finishAt = 1

        paint(canvas, w, h, open, trailRef.current, display, hi, lo, countAt, finishAt)

        const plotW = w - PAD.l - PAD.r
        const plotH = h - PAD.t - PAD.b
        const yAt = (v: number) => PAD.t + ((hi - v) / (hi - lo || 1)) * plotH
        const xAt = (t: number) => PAD.l + Math.min(1, Math.max(0, t)) * plotW

        const tip = mapTip(w, h, hi, lo, trailRef.current, display)
        if (liveBadgeRef.current) {
          liveBadgeRef.current.style.left = `min(${tip.x + 14}px, calc(100% - 7.5rem))`
          liveBadgeRef.current.style.top = `${tip.y}px`
        }
        if (tipDotRef.current) {
          tipDotRef.current.style.left = `${tip.x}px`
          tipDotRef.current.style.top = `${tip.y}px`
        }
        if (startBadgeRef.current) {
          startBadgeRef.current.style.left = `${PAD.l + 6}px`
          startBadgeRef.current.style.top = `${yAt(open)}px`
        }
        if (countMarkRef.current) {
          countMarkRef.current.style.left = `${xAt(countAt)}px`
          countMarkRef.current.style.top = `${PAD.t - 2}px`
        }
        if (finishMarkRef.current) {
          finishMarkRef.current.style.left = `${xAt(finishAt)}px`
          finishMarkRef.current.style.top = `${PAD.t - 2}px`
        }

        const label = formatPrice(display)
        if (label !== lastLabel) {
          lastLabel = label
          setLiveLabel(label)
        }
      }
      raf = requestAnimationFrame(frame)
    }

    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  const direction =
    displayRef.current > openPrice ? 'up' : displayRef.current < openPrice ? 'down' : 'flat'

  return (
    <div ref={wrapRef} className={cn('relative h-full min-h-[22rem] w-full overflow-hidden', className)}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full"
        aria-label={`${symbol} live price ${liveLabel}, ${formatMove(
          Number(liveLabel.replace(/,/g, '')) || openPrice,
          openPrice,
        )} vs open`}
      />

      {/* Count (betting ends) + Finish (round expires) timeline markers */}
      <div
        ref={countMarkRef}
        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
        aria-hidden
      >
        <span className="grid size-6 place-items-center rounded-full bg-[#f6c945] shadow-[0_0_12px_rgba(246,201,69,0.7)]">
          <Timer className="size-3.5 text-black" strokeWidth={2.6} />
        </span>
      </div>
      <div
        ref={finishMarkRef}
        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
        aria-hidden
      >
        <span className="grid size-6 place-items-center rounded-full bg-[#f6c945] shadow-[0_0_12px_rgba(246,201,69,0.7)]">
          <CheckeredFlagIcon className="size-3.5 text-black" />
        </span>
      </div>

      <span
        ref={tipDotRef}
        className={cn(
          'pointer-events-none absolute z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white',
          'shadow-[0_0_18px_rgba(246,201,69,1)]',
          (phase === 'betting' || phase === 'locked') && 'animate-pulse-ring',
        )}
        aria-hidden
      />

      <div
        ref={startBadgeRef}
        className="pointer-events-none absolute z-10 -translate-y-1/2 rounded-md bg-[#f6c945] px-2 py-1 shadow-lg"
      >
        <p className="text-[9px] leading-none font-bold tracking-wide text-black/55 uppercase">Start</p>
        <p className="tabular text-xs leading-tight font-black text-black">{startLabel}</p>
      </div>

      <div
        ref={liveBadgeRef}
        className="pointer-events-none absolute z-10 -translate-y-1/2 rounded-md bg-[#f6c945] px-2 py-1 shadow-lg"
      >
        <p className="text-[9px] leading-none font-bold tracking-wide text-black/55 uppercase">Live</p>
        <p className={cn('tabular text-xs leading-tight font-black text-black', direction === 'down' && 'opacity-90')}>
          {liveLabel}
        </p>
      </div>
    </div>
  )
}

function CheckeredFlagIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden focusable="false">
      <path
        fill="currentColor"
        d="M3 2.5h1.2v11H3zm1.2 0H13v7.2H4.2zm1.1 1.1v1.5h1.5V3.6zm3 0v1.5h1.5V3.6zm3 0v1.5H12V3.6zM5.3 6.6V8h1.5V6.6zm3 0V8h1.5V6.6zm3 0V8H12V6.6z"
      />
    </svg>
  )
}

/** Evenly re-sample by X so thinning never introduces kinks or gaps. */
function resampleTrail(trail: TrailPt[], cap: number): TrailPt[] {
  if (trail.length <= cap) return trail
  const first = trail[0]!
  const last = trail[trail.length - 1]!
  const out: TrailPt[] = [first]
  const inner = cap - 2
  for (let i = 1; i <= inner; i++) {
    const targetX = first.x + ((last.x - first.x) * i) / (inner + 1)
    // Find surrounding segment and lerp.
    let a = trail[0]!
    let b = trail[1] ?? trail[0]!
    for (let j = 1; j < trail.length; j++) {
      if (trail[j]!.x >= targetX) {
        a = trail[j - 1]!
        b = trail[j]!
        break
      }
      if (j === trail.length - 1) {
        a = trail[j - 1] ?? trail[j]!
        b = trail[j]!
      }
    }
    const span = b.x - a.x || 1
    const t = Math.min(1, Math.max(0, (targetX - a.x) / span))
    out.push({ x: targetX, y: a.y + (b.y - a.y) * t })
  }
  out.push(last)
  return out
}

/**
 * Wall-clock progress across betting + locked. Independent of SSE tick cadence
 * so the stroke keeps walking even when broadcasts pause.
 */
function roundProgress(
  phase: ChartPhase,
  timing: { phaseEndsAt: number; bettingMs: number; lockedMs: number },
  ticksLen: number,
  steps: number,
): number {
  const total = Math.max(1, timing.bettingMs + timing.lockedMs)
  const now = Date.now()

  if (phase === 'betting' && timing.phaseEndsAt > 0) {
    const started = timing.phaseEndsAt - timing.bettingMs
    return Math.min(timing.bettingMs / total, Math.max(0, (now - started) / total))
  }
  if (phase === 'locked' && timing.phaseEndsAt > 0) {
    const started = timing.phaseEndsAt - timing.lockedMs - timing.bettingMs
    return Math.min(1, Math.max(0, (now - started) / total))
  }
  if (phase === 'settled') return 1
  return Math.min(1, ticksLen / Math.max(1, steps))
}

function mapTip(
  w: number,
  h: number,
  hi: number,
  lo: number,
  trail: TrailPt[],
  display: number,
): { x: number; y: number } {
  const plotW = w - PAD.l - PAD.r
  const plotH = h - PAD.t - PAD.b
  const last = trail[trail.length - 1] ?? { x: 0, y: display }
  const x = PAD.l + Math.min(1, Math.max(0, last.x)) * plotW
  const y = PAD.t + ((hi - last.y) / (hi - lo || 1)) * plotH
  return { x, y }
}

/** Target half-band from live trail — open stays centred (Up/Down halves). */
function targetExtent(open: number, trail: TrailPt[], display: number): number {
  const base = Math.abs(open) || 1
  let peak = 0
  for (const p of trail) peak = Math.max(peak, Math.abs(p.y - open))
  peak = Math.max(peak, Math.abs(display - open))
  return Math.max(base * MIN_HALF_BAND, peak * BAND_PAD)
}

/** Nice round steps for axis labels that track the live scale. */
function niceStep(span: number, targetTicks: number): number {
  if (!(span > 0) || !(targetTicks > 0)) return 1
  const raw = span / targetTicks
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / pow
  const nice = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return nice * pow
}

function axisTicks(open: number, hi: number, lo: number): number[] {
  const span = hi - lo
  if (!(span > 0)) return [open]
  const step = niceStep(span, AXIS_SIDE_TICKS * 2 + 2)
  const start = Math.ceil(lo / step) * step
  const out: number[] = []
  for (let v = start; v <= hi + step * 0.001; v += step) {
    // Skip near-open — OPEN label already owns that slot.
    if (Math.abs(v - open) < step * 0.35) continue
    if (v > lo + span * 0.04 && v < hi - span * 0.04) out.push(v)
  }
  return out
}

/** EMA on Y, then Chaikin corner-cutting — BC’s liquid ribbon. Tip stays exact. */
function softenTrail(trail: TrailPt[]): TrailPt[] {
  if (trail.length < 3) return trail
  const tip = trail[trail.length - 1]!
  const ema: TrailPt[] = [{ ...trail[0]! }]
  let y = trail[0]!.y
  for (let i = 1; i < trail.length - 1; i++) {
    const p = trail[i]!
    y = y + (p.y - y) * (1 - PATH_SMOOTH)
    ema.push({ x: p.x, y })
  }
  ema.push({ x: tip.x, y: tip.y })
  return chaikin(ema, CHAIKIN_PASSES)
}

function chaikin(pts: TrailPt[], passes: number): TrailPt[] {
  let cur = pts
  for (let n = 0; n < passes; n++) {
    if (cur.length < 3) break
    const next: TrailPt[] = [{ ...cur[0]! }]
    for (let i = 0; i < cur.length - 1; i++) {
      const p = cur[i]!
      const q = cur[i + 1]!
      next.push({ x: 0.75 * p.x + 0.25 * q.x, y: 0.75 * p.y + 0.25 * q.y })
      next.push({ x: 0.25 * p.x + 0.75 * q.x, y: 0.25 * p.y + 0.75 * q.y })
    }
    next.push({ ...cur[cur.length - 1]! })
    cur = next
  }
  return cur
}

function paint(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  open: number,
  trail: TrailPt[],
  display: number,
  hi: number,
  lo: number,
  countAt: number,
  finishAt: number,
) {
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
  if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const padL = PAD.l
  const padR = PAD.r
  const padT = PAD.t
  const padB = PAD.b
  const plotW = w - padL - padR
  const plotH = h - padT - padB
  const midY = padT + plotH / 2
  const range = hi - lo || 1

  const xAt = (t: number) => padL + Math.min(1, Math.max(0, t)) * plotW
  const yAt = (v: number) => padT + ((hi - v) / range) * plotH

  const up = ctx.createLinearGradient(0, padT, 0, midY)
  up.addColorStop(0, 'rgba(36,224,122,0.28)')
  up.addColorStop(1, 'rgba(36,224,122,0.01)')
  ctx.fillStyle = up
  ctx.fillRect(padL, padT, plotW, plotH / 2)

  const down = ctx.createLinearGradient(0, midY, 0, padT + plotH)
  down.addColorStop(0, 'rgba(255,92,92,0.01)')
  down.addColorStop(1, 'rgba(255,92,92,0.28)')
  ctx.fillStyle = down
  ctx.fillRect(padL, midY, plotW, plotH / 2)

  // Dynamic guide ticks — slide with the live scale.
  const ticks = axisTicks(open, hi, lo)
  ctx.save()
  ctx.setLineDash([2, 6])
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = 1
  for (const tick of ticks) {
    const y = yAt(tick)
    ctx.beginPath()
    ctx.moveTo(padL, y)
    ctx.lineTo(padL + plotW, y)
    ctx.stroke()
  }
  ctx.restore()

  ctx.save()
  ctx.setLineDash([4, 5])
  ctx.strokeStyle = 'rgba(255,255,255,0.38)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padL, midY)
  ctx.lineTo(padL + plotW, midY)
  ctx.stroke()
  ctx.restore()

  // Count (lock start) + Finish (expiry) vertical timelines.
  drawTimeLine(ctx, xAt(countAt), padT, padT + plotH)
  drawTimeLine(ctx, xAt(finishAt), padT, padT + plotH)

  if (trail.length === 0) return

  const soft = softenTrail(trail)
  const pts = soft.map((p) => ({ x: xAt(p.x), y: yAt(p.y) }))

  ctx.beginPath()
  ctx.moveTo(pts[0]!.x, midY)
  drawCatmull(ctx, pts)
  ctx.lineTo(pts[pts.length - 1]!.x, midY)
  ctx.closePath()
  const fill = ctx.createLinearGradient(0, padT, 0, padT + plotH)
  if (display >= open) {
    fill.addColorStop(0, 'rgba(36,224,122,0.32)')
    fill.addColorStop(0.55, 'rgba(36,224,122,0.09)')
    fill.addColorStop(1, 'rgba(36,224,122,0)')
  } else {
    fill.addColorStop(0, 'rgba(255,92,92,0)')
    fill.addColorStop(0.45, 'rgba(255,92,92,0.09)')
    fill.addColorStop(1, 'rgba(255,92,92,0.32)')
  }
  ctx.fillStyle = fill
  ctx.fill()

  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  ctx.strokeStyle = 'rgba(246,201,69,0.22)'
  ctx.lineWidth = 7.5
  ctx.beginPath()
  drawCatmull(ctx, pts)
  ctx.stroke()

  ctx.strokeStyle = '#f6c945'
  ctx.lineWidth = 2.35
  ctx.beginPath()
  drawCatmull(ctx, pts)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(255,245,200,0.55)'
  ctx.lineWidth = 1
  ctx.beginPath()
  drawCatmull(ctx, pts)
  ctx.stroke()

  // Y-axis: rim + moving nice ticks + OPEN (always mid).
  const axisX = padL + plotW + 8
  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  ctx.font = '10px ui-sans-serif, system-ui, sans-serif'
  ctx.fillText(formatPrice(hi), axisX, padT + 10)
  ctx.fillText(formatPrice(lo), axisX, padT + plotH)

  ctx.fillStyle = 'rgba(255,255,255,0.4)'
  ctx.font = '10px ui-sans-serif, system-ui, sans-serif'
  for (const tick of ticks) {
    const y = yAt(tick)
    ctx.fillText(formatPrice(tick), axisX, y + 3)
  }

  ctx.fillStyle = 'rgba(255,255,255,0.45)'
  ctx.font = 'bold 9px ui-sans-serif, system-ui, sans-serif'
  ctx.fillText('OPEN', axisX, midY - 6)
  ctx.fillStyle = 'rgba(255,255,255,0.88)'
  ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif'
  ctx.fillText(formatPrice(open), axisX, midY + 10)
}

function drawTimeLine(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number) {
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.28)'
  ctx.lineWidth = 1.25
  ctx.beginPath()
  ctx.moveTo(x, top)
  ctx.lineTo(x, bottom)
  ctx.stroke()
  // Soft glow so the marker reads against green/red washes.
  ctx.strokeStyle = 'rgba(246,201,69,0.18)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(x, top)
  ctx.lineTo(x, bottom)
  ctx.stroke()
  ctx.restore()
}

/**
 * Catmull-Rom → cubic Bézier. Tension 0.5 = centripetal-ish default that
 * doesn’t overshoot like a pure CR spline, which matches BC Trade’s soft ribbon.
 */
function drawCatmull(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  if (pts.length === 0) return
  ctx.moveTo(pts[0]!.x, pts[0]!.y)
  if (pts.length === 1) return
  if (pts.length === 2) {
    ctx.lineTo(pts[1]!.x, pts[1]!.y)
    return
  }

  const tension = 0.5
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i === 0 ? 0 : i - 1]!
    const p1 = pts[i]!
    const p2 = pts[i + 1]!
    const p3 = pts[i + 2 < pts.length ? i + 2 : pts.length - 1]!

    const cp1x = p1.x + ((p2.x - p0.x) * tension) / 6
    const cp1y = p1.y + ((p2.y - p0.y) * tension) / 6
    const cp2x = p2.x - ((p3.x - p1.x) * tension) / 6
    const cp2y = p2.y - ((p3.y - p1.y) * tension) / 6
    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y)
  }
}
