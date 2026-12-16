'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BetControls } from '@/components/shared/BetControls'
import { GameFrame, HistoryChip } from './GameFrame'
import { useBet, pushHistory, type BetResponse } from './useBet'
import { rawMultiplierAt, timeToMultiplier } from '@/lib/games/crash'
import { useSession } from '@/store/session'
import { cn, formatMultiplier } from '@/lib/utils'

/** Presentation-only flight; the bet is already settled server-side. */
const FLIGHT_MS = 950

/** Plot padding in board % — mirrors CrashChart's readable margins. */
const PLOT = { x0: 8, x1: 92, y0: 14, y1: 88 } as const

const ASSETS = {
  bg: '/img/games/limbo-space-bg.jpg',
  rocket: '/img/games/limbo-rocket.png',
  flame: '/img/games/limbo-flame.png',
  explode: '/img/games/limbo-explode.png',
} as const

type Phase = 'idle' | 'flying' | 'settled'

type PlotScale = {
  /** Y ceiling (multiplier). */
  yMax: number
  /** X ceiling (ms on the crash timeline). */
  xMaxMs: number
  /** Crash-time when this round's result is reached. */
  endMs: number
}

/**
 * Same axis rules as CrashChart:
 *  - X = crash timeline (ms)
 *  - Y = multiplier score
 * Auto-range so the tip sits ~85% up / across with headroom.
 */
function plotScale(final: number, target: number): PlotScale {
  const endMs = Math.max(400, timeToMultiplier(Math.max(final, 1.01)))
  const yMax = Math.max(2, final * 1.15, target * 1.08)
  // Keep a Crash-like minimum window so early busts stay left (not stretched full-width).
  const xMaxMs = Math.max(8000, endMs * 1.15, timeToMultiplier(Math.min(yMax, 10)) * 0.35)
  return { yMax, xMaxMs, endMs }
}

function sx(ms: number, xMaxMs: number) {
  return PLOT.x0 + (Math.max(0, ms) / xMaxMs) * (PLOT.x1 - PLOT.x0)
}

function sy(mult: number, yMax: number) {
  const n = Math.min(1, Math.max(0, (mult - 1) / Math.max(yMax - 1, 0.01)))
  return PLOT.y1 - n * (PLOT.y1 - PLOT.y0)
}

function pointAt(ms: number, mult: number, scale: PlotScale) {
  return { x: sx(ms, scale.xMaxMs), y: sy(mult, scale.yMax) }
}

/** Smoothstep for presentation clock only — path geometry still uses crash time. */
function smoothstep(t: number) {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}

/**
 * Live score along the crash curve for this round.
 * Progress 0..1 → elapsed 0..endMs, multiplier = e^(rate·t) capped at final.
 */
function sampleAtProgress(progress: number, final: number, scale: PlotScale) {
  const t = Math.max(0, Math.min(1, progress))
  const elapsed = t * scale.endMs
  const raw = rawMultiplierAt(elapsed)
  const mult = t >= 1 ? final : Math.min(final, raw)
  const p = pointAt(elapsed, mult, scale)
  return { ...p, mult, elapsed }
}

function tiltAt(progress: number, final: number, scale: PlotScale) {
  const a = sampleAtProgress(Math.max(0, progress - 0.016), final, scale)
  const b = sampleAtProgress(progress, final, scale)
  return (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI
}

/** Same smooth-line trick as CrashChart — midpoints + quadratic segments. */
function smoothPath(points: readonly { x: number; y: number }[]): string {
  if (points.length === 0) return ''
  let d = `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`
  if (points.length === 1) return d
  for (let i = 1; i < points.length - 1; i++) {
    const c = points[i]
    const n = points[i + 1]
    d += `Q${c.x.toFixed(2)} ${c.y.toFixed(2)} ${((c.x + n.x) / 2).toFixed(2)} ${((c.y + n.y) / 2).toFixed(2)}`
  }
  const last = points[points.length - 1]
  d += `L${last.x.toFixed(2)} ${last.y.toFixed(2)}`
  return d
}

/** Sample the real crash exponential up to `untilProgress` (0..1 of this round). */
function sampleCurve(final: number, scale: PlotScale, untilProgress: number, steps = 56) {
  const end = Math.max(0.001, Math.min(1, untilProgress))
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * end
    pts.push(sampleAtProgress(t, final, scale))
  }
  // Exact tip
  pts[pts.length - 1] = sampleAtProgress(end, final, scale)
  return pts
}

/** Faint guide: crash curve across the current plot window. */
function sampleGuide(scale: PlotScale, steps = 56) {
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i <= steps; i++) {
    const ms = (i / steps) * scale.xMaxMs
    const m = Math.min(scale.yMax, rawMultiplierAt(ms))
    pts.push(pointAt(ms, m, scale))
  }
  return pts
}

export function LimboGame() {
  const currency = useSession((s) => s.currency)
  const { bet, busy } = useBet()

  const [wager, setWager] = useState('1')
  const [targetMultiplier, setTarget] = useState(2)
  const [result, setResult] = useState<BetResponse | null>(null)
  const [history, setHistory] = useState<{ value: number; won: boolean }[]>([])
  const [phase, setPhase] = useState<Phase>('idle')
  const [flightId, setFlightId] = useState(0)
  /** Settled / idle readout only — live digits update via DOM during flight. */
  const [settledReadout, setSettledReadout] = useState(1)

  const winChance = useMemo(() => 99 / targetMultiplier, [targetMultiplier])
  const profit = useMemo(
    () => ((Number(wager) || 0) * targetMultiplier - (Number(wager) || 0)).toFixed(2),
    [wager, targetMultiplier],
  )

  const finalValue = (result?.outcome.result as number | undefined) ?? 1
  const won = result?.won ?? null
  const flying = phase === 'flying'

  const onFlightEnd = useCallback((final: number, didWin: boolean) => {
    setSettledReadout(final)
    setPhase('settled')
    setHistory((h) => pushHistory(h, { value: final, won: didWin }))
  }, [])

  async function play() {
    if (busy || flying) return
    const revealMs = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : FLIGHT_MS
    const response = await bet({ game: 'limbo', currency, wager, targetMultiplier }, revealMs)
    if (!response) return
    setResult(response)
    setSettledReadout(1)
    setPhase('flying')
    setFlightId((n) => n + 1)
  }

  return (
    <GameFrame
      fillStage
      stageClassName="bg-[#070e1a]"
      history={history.map((h, i) => (
        <HistoryChip key={i} value={formatMultiplier(h.value)} won={h.won} />
      ))}
      board={
        <LimboBoard
          phase={phase}
          won={won}
          targetMultiplier={targetMultiplier}
          winChance={winChance}
          flightId={flightId}
          finalValue={finalValue}
          settledReadout={settledReadout}
          onFlightEnd={onFlightEnd}
        />
      }
      controls={
        <BetControls
          wager={wager}
          onWagerChange={setWager}
          onBet={play}
          busy={busy || flying}
          profitOnWin={profit}
          betLabel="Bet"
        >
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-muted">Target multiplier</span>
            <span className="flex items-center gap-1 rounded-lg border border-line bg-surface px-3 focus-within:border-brand/60">
              <input
                type="number"
                min={1.01}
                step="any"
                value={targetMultiplier}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  if (Number.isFinite(v)) setTarget(Math.max(1.01, Math.min(1_000_000, v)))
                }}
                className="tabular no-spin h-10 w-full min-w-0 bg-transparent text-sm outline-none"
              />
              <span className="shrink-0 text-xs text-faint">×</span>
            </span>
          </label>

          <div className="grid grid-cols-4 gap-1.5">
            {[1.5, 2, 5, 10].map((m) => (
              <button
                key={m}
                onClick={() => setTarget(m)}
                className={cn(
                  'h-8 rounded-md text-xs font-semibold transition-colors',
                  targetMultiplier === m
                    ? 'bg-elevated text-ink'
                    : 'bg-surface text-muted hover:bg-elevated hover:text-ink',
                )}
              >
                {m}×
              </button>
            ))}
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-muted">Win chance</p>
            <div className="tabular rounded-lg border border-line bg-surface px-3 py-2.5 text-sm">
              {winChance.toFixed(4)}%
            </div>
          </div>
        </BetControls>
      }
    />
  )
}

function LimboBoard({
  phase,
  won,
  targetMultiplier,
  winChance,
  flightId,
  finalValue,
  settledReadout,
  onFlightEnd,
}: {
  phase: Phase
  won: boolean | null
  targetMultiplier: number
  winChance: number
  flightId: number
  finalValue: number
  settledReadout: number
  onFlightEnd: (final: number, didWin: boolean) => void
}) {
  const settled = phase === 'settled'
  const flying = phase === 'flying'
  const winTone = settled && won === true
  const loseTone = settled && won === false

  // Crash axes: X = timeline (ms), Y = score (multiplier). Same auto-range idea as CrashChart.
  const scale = useMemo(
    () => plotScale(flying || settled ? finalValue : Math.max(targetMultiplier, 2), targetMultiplier),
    [flying, settled, finalValue, targetMultiplier],
  )
  const targetY = sy(targetMultiplier, scale.yMax)

  const rocketRef = useRef<HTMLDivElement>(null)
  const flameRef = useRef<HTMLImageElement>(null)
  const readoutRef = useRef<HTMLDivElement>(null)
  const trailRef = useRef<SVGPathElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const crossedRef = useRef(false)
  const [crossedTarget, setCrossedTarget] = useState(false)

  const guideD = useMemo(() => smoothPath(sampleGuide(scale)), [scale])

  // Idle / settled placement on the crash plot
  useEffect(() => {
    if (flying) return
    const t = settled ? 1 : 0
    const sample = sampleAtProgress(t, settled ? finalValue : 1.01, scale)
    const tilt = settled && loseTone ? 28 : tiltAt(Math.max(t, 0.02), settled ? finalValue : 1.01, scale)
    const el = rocketRef.current
    if (el) {
      el.style.left = `${sample.x}%`
      el.style.top = `${sample.y}%`
      el.style.transform = `translate(-50%, -50%) rotate(${tilt}deg) scale(${loseTone ? 0.86 : settled ? 1.05 : 0.95})`
      el.style.transition =
        'left 560ms cubic-bezier(0.22, 0.82, 0.2, 1), top 560ms cubic-bezier(0.22, 0.82, 0.2, 1), transform 560ms cubic-bezier(0.22, 0.82, 0.2, 1)'
    }
    if (glowRef.current) {
      glowRef.current.style.left = `${sample.x}%`
      glowRef.current.style.top = `${sample.y}%`
    }
    if (trailRef.current) {
      trailRef.current.setAttribute(
        'd',
        settled ? smoothPath(sampleCurve(finalValue, scale, 1)) : '',
      )
    }
  }, [flying, settled, finalValue, scale, loseTone])

  // Smooth rAF flight — path uses crash time/score; clock is presentation-only.
  useEffect(() => {
    if (!flying) return

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReduced) {
      onFlightEnd(finalValue, finalValue >= targetMultiplier)
      return
    }

    crossedRef.current = false
    setCrossedTarget(false)

    const rocket = rocketRef.current
    const trail = trailRef.current
    const glow = glowRef.current
    const readout = readoutRef.current
    const flame = flameRef.current
    if (rocket) rocket.style.transition = 'none'

    const start = performance.now()
    let frame = 0
    let lastCrossNotify = false

    const tick = (now: number) => {
      const raw = Math.min(1, (now - start) / FLIGHT_MS)
      // Soft presentation clock; geometry still samples the real crash exponential.
      const t = smoothstep(raw)
      const sample = sampleAtProgress(raw >= 1 ? 1 : t, finalValue, scale)
      const { x, y, mult: m } = sample
      const tilt = tiltAt(raw >= 1 ? 1 : t, finalValue, scale) + Math.sin(t * Math.PI * 3) * 1.4
      const rocketScale = 0.92 + t * 0.12

      if (rocket) {
        rocket.style.left = `${x}%`
        rocket.style.top = `${y}%`
        rocket.style.transform = `translate(-50%, -50%) rotate(${tilt}deg) scale(${rocketScale})`
      }
      if (glow) {
        glow.style.left = `${x}%`
        glow.style.top = `${y}%`
        glow.style.background =
          m >= targetMultiplier
            ? `rgba(32,223,131,${0.22 + t * 0.3})`
            : `rgba(91,140,255,${0.16 + t * 0.38})`
      }
      if (flame) {
        flame.style.opacity = String(0.7 + t * 0.3)
      }
      if (readout) {
        readout.textContent = `${m.toFixed(2)}×`
        readout.style.color = m >= targetMultiplier ? 'var(--color-brand)' : '#fff'
        readout.style.textShadow =
          m >= targetMultiplier
            ? `0 0 ${14 + t * 26}px rgba(32,223,131,0.55)`
            : `0 0 ${12 + t * 28}px rgba(124,180,255,0.55)`
      }
      if (trail) {
        trail.setAttribute('d', smoothPath(sampleCurve(finalValue, scale, Math.max(0.02, t))))
        trail.setAttribute(
          'stroke',
          m >= targetMultiplier ? 'rgba(32,223,131,0.8)' : 'rgba(124,180,255,0.85)',
        )
      }

      const crossed = m >= targetMultiplier
      if (crossed !== lastCrossNotify) {
        lastCrossNotify = crossed
        crossedRef.current = crossed
        setCrossedTarget(crossed)
      }

      if (raw < 1) {
        frame = requestAnimationFrame(tick)
        return
      }

      onFlightEnd(finalValue, finalValue >= targetMultiplier)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [flying, flightId, finalValue, scale, targetMultiplier, onFlightEnd])

  const thrusting = flying || phase === 'idle'
  const shakeClass = loseTone ? 'limbo-shake' : winTone ? 'limbo-settle-win' : undefined
  const crossingNow = flying && crossedTarget

  const glowColor = winTone
    ? 'rgba(32,223,131,0.45)'
    : loseTone
      ? 'rgba(255,77,79,0.38)'
      : 'rgba(91,140,255,0.2)'

  return (
    <div
      className={cn(
        'relative h-full min-h-[26rem] w-full overflow-hidden',
        shakeClass,
      )}
    >
      <img
        src={ASSETS.bg}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
        draggable={false}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-[#070e1a]/70" />

      {flying && <WarpStreaks />}

      <div
        ref={glowRef}
        className="pointer-events-none absolute h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
        style={{
          left: '12%',
          top: '88%',
          background: glowColor,
          opacity: flying || settled ? 1 : 0.45,
        }}
        aria-hidden
      />

      <svg
        className="pointer-events-none absolute inset-0 z-[1] h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden
      >
        <path
          d={guideD}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth="0.45"
          strokeDasharray="1.8 1.5"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          ref={trailRef}
          d=""
          fill="none"
          stroke={
            winTone
              ? 'rgba(32,223,131,0.75)'
              : loseTone
                ? 'rgba(255,77,79,0.65)'
                : 'rgba(124,180,255,0.85)'
          }
          strokeWidth="0.75"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          style={{ filter: 'drop-shadow(0 0 5px rgba(91,140,255,0.55))' }}
        />
      </svg>

      {/* Target orbit line */}
      <div
        className={cn(
          'pointer-events-none absolute inset-x-5 z-[2] flex items-center gap-3',
          crossingNow || winTone ? 'limbo-orbit-hot' : undefined,
        )}
        style={{ top: `${targetY}%`, transform: 'translateY(-50%)' }}
        aria-hidden
      >
        <div
          className={cn(
            'h-px flex-1 border-t border-dashed',
            crossingNow || winTone
              ? 'border-brand/75'
              : loseTone
                ? 'border-danger/40'
                : 'border-white/30',
          )}
        />
        <span
          className={cn(
            'tabular shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wide uppercase shadow-lg backdrop-blur-md',
            crossingNow || winTone
              ? 'bg-brand/25 text-brand ring-1 ring-brand/40'
              : loseTone
                ? 'bg-danger/20 text-danger/90 ring-1 ring-danger/30'
                : 'bg-black/55 text-white/70 ring-1 ring-white/15',
          )}
        >
          Target {targetMultiplier.toFixed(2)}×
        </span>
        <div
          className={cn(
            'h-px flex-1 border-t border-dashed',
            crossingNow || winTone
              ? 'border-brand/75'
              : loseTone
                ? 'border-danger/40'
                : 'border-white/30',
          )}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-[16%] z-[2] flex flex-col items-center sm:top-[14%]">
        {flying ? (
          <div
            ref={readoutRef}
            className="tabular limbo-ticker text-7xl font-black tracking-tight text-white sm:text-8xl"
          >
            1.00×
          </div>
        ) : (
          <div
            key={settled ? `settle-${flightId}` : 'idle'}
            className={cn(
              'tabular text-7xl font-black tracking-tight sm:text-8xl',
              settled && 'animate-pop',
              winTone && 'text-brand',
              loseTone && 'text-danger',
              !settled && 'text-white/45',
            )}
            style={
              winTone
                ? { textShadow: '0 0 36px rgba(32,223,131,0.6)' }
                : loseTone
                  ? { textShadow: '0 0 28px rgba(255,77,79,0.5)' }
                  : { textShadow: '0 2px 18px rgba(0,0,0,0.55)' }
            }
          >
            {settledReadout.toFixed(2)}
            <span className="text-4xl sm:text-5xl">×</span>
          </div>
        )}

        {(winTone || loseTone) && (
          <div
            className={cn(
              'mt-2 rounded-full px-3 py-1 text-xs font-bold tracking-wide uppercase animate-pop backdrop-blur-sm',
              winTone ? 'bg-brand/25 text-brand' : 'bg-danger/25 text-danger',
            )}
          >
            {winTone ? 'Cleared orbit' : 'Exploded'}
          </div>
        )}

        {loseTone && <div className="limbo-burst pointer-events-none absolute inset-0" aria-hidden />}
        {winTone && <div className="limbo-win-rings pointer-events-none absolute inset-0" aria-hidden />}
      </div>

      <div
        ref={rocketRef}
        className="pointer-events-none absolute z-[3] will-change-transform"
        style={{ left: '12%', top: '88%', transform: 'translate(-50%, -50%)' }}
        aria-hidden
      >
        {loseTone ? (
          <img
            key={`boom-${flightId}`}
            src={ASSETS.explode}
            alt=""
            className="limbo-explode h-28 w-28 object-contain sm:h-32 sm:w-32"
            draggable={false}
          />
        ) : (
          <div
            className={cn(
              'relative h-[5.5rem] w-[3.35rem] sm:h-[6.5rem] sm:w-[4rem]',
              (crossingNow || winTone) && 'limbo-rocket-boost',
            )}
          >
            {thrusting && (
              <img
                ref={flameRef}
                src={ASSETS.flame}
                alt=""
                className="limbo-asset-flame pointer-events-none absolute left-1/2 z-0 w-[58%] object-contain object-top"
                style={{ top: '72%', opacity: 0.65, mixBlendMode: 'screen' }}
                draggable={false}
              />
            )}
            <img
              src={ASSETS.rocket}
              alt=""
              className="relative z-[1] h-full w-full object-contain drop-shadow-[0_12px_28px_rgba(59,107,255,0.55)]"
              draggable={false}
            />
          </div>
        )}
      </div>

      <p className="absolute inset-x-0 bottom-3 z-[2] text-center text-sm text-white/55">
        Target <span className="tabular font-semibold text-white">{targetMultiplier.toFixed(2)}×</span>
        <span className="mx-2 text-white/25">·</span>
        Win chance <span className="tabular font-semibold text-white">{winChance.toFixed(4)}%</span>
      </p>
    </div>
  )
}

function WarpStreaks() {
  const streaks = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        id: i,
        left: 6 + ((i * 17) % 88),
        delay: (i % 5) * 0.1,
        len: 18 + (i % 4) * 12,
        rot: -22 - (i % 5) * 5,
      })),
    [],
  )

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60" aria-hidden>
      {streaks.map((s) => (
        <span
          key={s.id}
          className="limbo-streak absolute w-px rounded-full bg-gradient-to-b from-transparent via-white/50 to-transparent"
          style={{
            left: `${s.left}%`,
            height: s.len,
            top: '-12%',
            animationDelay: `${s.delay}s`,
            transform: `rotate(${s.rot}deg)`,
          }}
        />
      ))}
    </div>
  )
}
