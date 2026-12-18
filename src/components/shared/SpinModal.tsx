'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Sparkles, Trophy, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'

const SPIN_MS = 4200

interface Prize {
  index: number
  label: string
  amount: string
  currency: string
  color: string
}

interface SpinStatus {
  available: boolean
  remaining?: number
  limit?: number
  xmas?: boolean
  nextAt: string
  prizes: Prize[]
  currency: string
  today: { prizeIndex: number; amount: string; currency: string } | null
}

export function SpinModal() {
  const { user, spinOpen, closeSpin, openAuth, refresh, setBalance } = useSession()
  const [status, setStatus] = useState<SpinStatus | null>(null)
  const [loading, setLoading] = useState(false)
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [landed, setLanded] = useState<number | null>(null)
  const [countdown, setCountdown] = useState('')
  const turns = useRef(0)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const res = await fetch('/api/bonus/spin')
      if (!res.ok) throw new Error('Could not load daily spin')
      const data = (await res.json()) as SpinStatus
      setStatus(data)
      const count = data.prizes.length || 8
      const slice = 360 / count
      if (data.today) {
        setLanded(data.today.prizeIndex)
        turns.current = 0
        setRotation(-(data.today.prizeIndex * slice + slice / 2))
      } else {
        setLanded(null)
        turns.current = 0
        setRotation(0)
      }
    } catch {
      /* handled by empty state */
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!spinOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !spinning) closeSpin()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [spinOpen, spinning, closeSpin])

  useEffect(() => {
    if (!spinOpen || !user) return
    void load()
  }, [spinOpen, user, load])

  useEffect(() => {
    if (!spinOpen || !status || status.available) {
      setCountdown('')
      return
    }
    function tick() {
      const ms = new Date(status!.nextAt).getTime() - Date.now()
      if (ms <= 0) {
        setCountdown('Ready')
        void load()
        return
      }
      const h = Math.floor(ms / 3_600_000)
      const m = Math.floor((ms % 3_600_000) / 60_000)
      const s = Math.floor((ms % 60_000) / 1000)
      setCountdown(
        `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`,
      )
    }
    tick()
    const id = window.setInterval(tick, 1000)
    return () => window.clearInterval(id)
  }, [spinOpen, status, load])

  const prizes = status?.prizes ?? []
  const slice = prizes.length ? 360 / prizes.length : 45

  const conic = useMemo(() => {
    if (!prizes.length) return 'conic-gradient(#283548, #1a232e)'
    const stops = prizes.flatMap((p, i) => {
      const start = (i / prizes.length) * 100
      const end = ((i + 1) / prizes.length) * 100
      return [`${p.color} ${start}%`, `${p.color} ${end}%`]
    })
    return `conic-gradient(from 0deg, ${stops.join(', ')})`
  }, [prizes])

  async function spin() {
    if (!user || spinning || !status?.available) return
    setSpinning(true)
    setLanded(null)
    try {
      const res = await fetch('/api/bonus/spin', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Spin failed')

      turns.current += 6
      const target = turns.current * 360 - (data.prizeIndex * slice + slice / 2)
      setRotation(target)

      window.setTimeout(() => {
        setSpinning(false)
        setLanded(data.prizeIndex)
        setBalance(data.currency, data.balance)
        void refresh()
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                available: (data.remaining ?? 0) > 0,
                remaining: data.remaining ?? 0,
                limit: data.limit ?? prev.limit,
                xmas: data.xmas ?? prev.xmas,
                nextAt: data.nextAt,
                today: {
                  prizeIndex: data.prizeIndex,
                  amount: data.amount,
                  currency: data.currency,
                },
              }
            : prev,
        )
      }, SPIN_MS)
    } catch {
      setSpinning(false)
      void load()
    }
  }

  if (!spinOpen) return null

  if (!user) {
    return (
      <div className="fixed inset-0 z-[60]">
        <div className="absolute inset-0 bg-[#000000aa]" onClick={closeSpin} aria-hidden />
        <div className="absolute inset-x-4 top-1/2 mx-auto max-w-sm -translate-y-1/2 rounded-2xl border border-white/10 bg-[#1a232e] p-6 text-center shadow-2xl">
          <p className="mb-4 text-sm text-[#98A7B5]">Sign in to claim your daily lucky spin.</p>
          <Button
            className="bz-play w-full text-white"
            onClick={() => {
              closeSpin()
              openAuth('login')
            }}
          >
            Sign in
          </Button>
          <button
            type="button"
            onClick={closeSpin}
            className="mt-3 text-xs text-[#98A7B5] hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    )
  }

  const canSpin = Boolean(status?.available && !spinning && !loading)

  return (
    <div className="fixed inset-0 z-[60]">
      <div
        className="absolute inset-0 bg-[#050b16]/80 backdrop-blur-sm"
        onClick={() => {
          if (!spinning) closeSpin()
        }}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Daily Lucky Spin"
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[min(94dvh,760px)] w-full max-w-[440px] flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-gradient-to-b from-[#13253e] via-[#0e1b2f] to-[#0a1424] shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:inset-y-auto sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
      >
        {/* Ambient top glow */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full bg-[#00bae6]/20 blur-3xl"
        />

        <header className="relative flex shrink-0 flex-col items-center px-5 pb-2 pt-5">
          <span className="mb-1.5 inline-flex items-center gap-1 rounded-full border border-[#fbbf24]/30 bg-[#fbbf24]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#fcd34d]">
            <Sparkles className="size-3" />
            {status?.xmas ? 'Christmas Bonus' : 'Daily Bonus'}
          </span>
          <h2 className="text-xl font-extrabold tracking-tight text-white">Daily Lucky Spin</h2>
          <p className="mt-0.5 text-center text-xs text-[#94a3b8]">
            {status?.xmas
              ? `${status.limit ?? 3} free spins each UTC day · ${status.remaining ?? 0} left today`
              : 'One free spin each UTC day · wins credit directly to USDT'}
          </p>
          <button
            type="button"
            onClick={closeSpin}
            disabled={spinning}
            aria-label="Close"
            className="absolute right-3.5 top-3.5 grid size-8 place-items-center rounded-full border border-white/10 bg-white/5 text-[#98A7B5] transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-3">
          {/* Wheel stage */}
          <div className="relative mx-auto w-full max-w-[310px]">
            {/* Soft aura behind wheel */}
            <div
              aria-hidden
              className={cn(
                'pointer-events-none absolute -inset-3 rounded-full bg-radial from-[#fbbf24]/20 via-[#00bae6]/10 to-transparent blur-2xl transition-opacity duration-500',
                spinning ? 'opacity-100' : 'opacity-70',
              )}
            />

            <div className="relative aspect-square w-full">
              {/* Fixed top pointer */}
              <div
                className="pointer-events-none absolute left-1/2 -top-2 z-30 flex -translate-x-1/2 flex-col items-center"
                aria-hidden
              >
                <div className="size-3 rounded-full border-2 border-[#78350f] bg-[#fef08a] shadow-md" />
                <div className="-mt-1 h-0 w-0 border-x-[12px] border-t-[22px] border-x-transparent border-t-[#fbbf24] drop-shadow-[0_4px_6px_rgba(0,0,0,0.6)]" />
              </div>

              {/* Metallic gold outer bezel with rim bulbs */}
              <div className="absolute inset-0 rounded-full bg-gradient-to-b from-[#fde68a] via-[#f59e0b] to-[#92400e] p-[11px] shadow-[0_14px_40px_rgba(0,0,0,0.55),inset_0_2px_4px_rgba(255,255,255,0.45)]">
                {/* 16 rim LED studs */}
                {Array.from({ length: 16 }).map((_, idx) => (
                  <span
                    key={`bulb-${idx}`}
                    aria-hidden
                    className="pointer-events-none absolute inset-[2px]"
                    style={{ transform: `rotate(${idx * 22.5}deg)` }}
                  >
                    <span
                      className={cn(
                        'mx-auto block size-[5px] rounded-full',
                        idx % 2 === 0
                          ? 'bg-[#fef9c3] shadow-[0_0_6px_#fef08a]'
                          : 'bg-[#fbbf24]/80',
                        spinning && 'animate-pulse',
                      )}
                    />
                  </span>
                ))}

                {/* Inner dark recess */}
                <div className="relative size-full rounded-full bg-[#091526] p-[3px] shadow-[inset_0_3px_10px_rgba(0,0,0,0.65)]">
                  {/* Rotating wheel disc */}
                  <div
                    className="relative size-full overflow-hidden rounded-full"
                    style={{
                      background: conic,
                      transform: `rotate(${rotation}deg)`,
                      transitionProperty: 'transform',
                      transitionDuration: spinning ? `${SPIN_MS}ms` : '0ms',
                      transitionTimingFunction: 'cubic-bezier(0.12, 0.75, 0.08, 1)',
                    }}
                  >
                    {/* Subtle depth sheen over slices */}
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.22)_0%,rgba(255,255,255,0.08)_55%,rgba(0,0,0,0.28)_100%)]"
                    />

                    {/* Slice dividers */}
                    {prizes.map((_, i) => (
                      <div
                        key={`sep-${i}`}
                        className="pointer-events-none absolute left-1/2 top-0 z-[1] h-1/2 w-[1.5px] origin-bottom bg-white/25"
                        style={{ transform: `translateX(-50%) rotate(${i * slice}deg)` }}
                      />
                    ))}

                    {/* Prize labels */}
                    {prizes.map((prize, i) => {
                      const mid = i * slice + slice / 2
                      const isWinner = landed === i && !spinning
                      return (
                        <div
                          key={prize.index}
                          className="pointer-events-none absolute inset-0"
                          style={{ transform: `rotate(${mid}deg)` }}
                        >
                          <div className="absolute left-1/2 top-[9%] flex -translate-x-1/2 flex-col items-center">
                            <span
                              className={cn(
                                'text-[15px] font-black leading-none tracking-tight text-white drop-shadow-[0_2px_3px_rgba(0,0,0,0.75)]',
                                isWinner && 'scale-110 text-[#fef08a]',
                              )}
                            >
                              {prize.label}
                            </span>
                            <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-white/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]">
                              {prize.currency}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {/* Fixed center hub (stays upright & clickable) */}
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-[30%] z-10 rounded-full bg-gradient-to-b from-[#fef08a] via-[#f59e0b] to-[#92400e] p-[3px] shadow-[0_8px_24px_rgba(0,0,0,0.65),0_0_20px_rgba(245,158,11,0.28)]"
                  >
                    <div className="size-full rounded-full bg-gradient-to-b from-[#172a45] to-[#071120] p-[4px] shadow-[inset_0_3px_8px_rgba(0,0,0,0.85)]">
                      <div className="size-full rounded-full border border-[#fbbf24]/35 bg-[#091526]" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void spin()}
                    disabled={!canSpin}
                    aria-label="Spin the wheel"
                    className={cn(
                      'group absolute inset-[35.5%] z-20 flex flex-col items-center justify-center overflow-hidden rounded-full border-2 border-[#fde68a]/80 bg-[radial-gradient(circle_at_35%_25%,#67e8f9_0%,#00bae6_42%,#0369a1_100%)] text-white shadow-[inset_0_3px_6px_rgba(255,255,255,0.6),inset_0_-4px_10px_rgba(3,53,84,0.75),0_6px_18px_rgba(0,186,230,0.45)] transition-all duration-150',
                      canSpin
                        ? 'cursor-pointer hover:scale-[1.04] hover:brightness-110 active:scale-95'
                        : 'cursor-default opacity-90 saturate-75',
                    )}
                  >
                    {/* Top specular highlight */}
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-x-[16%] top-[6%] h-[34%] rounded-full bg-gradient-to-b from-white/55 to-transparent"
                    />
                    <span className="relative text-[13px] font-black uppercase tracking-[0.14em] drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)]">
                      {spinning ? '•••' : 'SPIN'}
                    </span>
                    {!spinning && (
                      <span className="relative -mt-0.5 text-[8px] font-bold uppercase tracking-[0.2em] text-[#e0f2fe]/90">
                        {status?.available ? 'FREE' : 'DAILY'}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Action & result area */}
          <div className="mt-5 flex flex-col items-center gap-3">
            <Button
              size="xl"
              className={cn(
                'w-full max-w-[260px] rounded-xl font-bold tracking-wide text-white shadow-lg transition',
                canSpin
                  ? 'bz-play shadow-[#00bae6]/25 hover:brightness-110'
                  : 'bg-[#17283f] text-[#94a3b8] ring-1 ring-white/10',
              )}
              loading={spinning || loading}
              disabled={!canSpin}
              onClick={() => void spin()}
            >
              {spinning
                ? 'Spinning…'
                : status?.available
                  ? 'Spin Free Now'
                  : countdown
                    ? `Next spin in ${countdown}`
                    : 'Come back tomorrow'}
            </Button>

            {status?.today && !spinning ? (
              <div className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#00bae6]/25 bg-[#00bae6]/10 px-4 py-2 text-sm font-semibold text-[#7ce6ff]">
                <Trophy className="size-4 shrink-0 text-[#fcd34d]" />
                <span>
                  Today&apos;s win:{' '}
                  <strong className="font-extrabold text-white">
                    +{status.today.amount} {status.today.currency}
                  </strong>
                </span>
              </div>
            ) : (
              <p className="text-xs text-[#64748b]">Win up to 100.00 USDT every day</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
