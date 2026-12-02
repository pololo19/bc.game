'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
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
    } catch (err) {
      toast.error((err as Error).message)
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
    return `conic-gradient(from -90deg, ${stops.join(', ')})`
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
        toast.success(`You won ${data.amount} ${data.currency}!`)
        void refresh()
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                available: false,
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
    } catch (err) {
      setSpinning(false)
      toast.error((err as Error).message)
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

  return (
    <div className="fixed inset-0 z-[60]">
      <div
        className="absolute inset-0 bg-[#000000aa]"
        onClick={() => {
          if (!spinning) closeSpin()
        }}
        aria-hidden
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Daily Lucky Spin"
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[min(94dvh,720px)] w-full max-w-md flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#122033] shadow-2xl sm:inset-y-auto sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl"
      >
        <header className="relative flex shrink-0 items-center justify-center px-4 pb-1 pt-4">
          <h2 className="text-base font-bold text-white">Daily Lucky Spin</h2>
          <button
            type="button"
            onClick={closeSpin}
            disabled={spinning}
            aria-label="Close"
            className="absolute right-3 grid size-8 place-items-center rounded-full text-[#98A7B5] hover:bg-white/5 hover:text-white disabled:opacity-40"
          >
            <X className="size-4" />
          </button>
        </header>
        <p className="shrink-0 px-6 pb-2 text-center text-xs text-[#98A7B5]">
          One free spin each UTC day · wins credit to USDT
        </p>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6 pt-2">
          <div className="mx-auto w-full max-w-[300px]">
            <div className="relative aspect-square w-full">
              {/* Pointer — fixed, not spinning */}
              <div className="absolute left-1/2 top-0 z-30 -translate-x-1/2" aria-hidden>
                <div className="h-0 w-0 border-x-[11px] border-t-[20px] border-x-transparent border-t-[#fbbf24] drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]" />
              </div>

              {/* Outer rim */}
              <div className="absolute inset-0 rounded-full bg-gradient-to-b from-[#fcd34d] to-[#b45309] p-[7px] shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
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
                  {/* Slice dividers */}
                  {prizes.map((_, i) => (
                    <div
                      key={`sep-${i}`}
                      className="pointer-events-none absolute left-1/2 top-0 z-[1] h-1/2 w-px origin-bottom bg-black/25"
                      style={{ transform: `translateX(-50%) rotate(${i * slice}deg)` }}
                    />
                  ))}

                  {/* Labels */}
                  {prizes.map((prize, i) => {
                    const mid = i * slice + slice / 2
                    return (
                      <div
                        key={prize.index}
                        className="pointer-events-none absolute inset-0"
                        style={{ transform: `rotate(${mid}deg)` }}
                      >
                        <span
                          className={cn(
                            'absolute left-1/2 top-[11%] -translate-x-1/2 text-[13px] font-black tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.7)]',
                            landed === i && !spinning && 'text-[#fef08a]',
                          )}
                        >
                          {prize.label}
                        </span>
                      </div>
                    )
                  })}

                  {/* Hub — solid, no decorative PNG overlays */}
                  <div className="absolute inset-[31%] z-10 rounded-full bg-[#0b1a2c] shadow-[inset_0_0_0_3px_#f59e0b,0_4px_12px_rgba(0,0,0,0.35)]" />
                  <div className="absolute inset-[36%] z-20 grid place-items-center rounded-full bg-gradient-to-b from-[#00bae6] to-[#007aa3] text-[11px] font-black uppercase tracking-wide text-white shadow-[inset_0_1px_2px_#7ce6ff]">
                    Spin
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center gap-2">
            <Button
              size="xl"
              className="bz-play min-w-[200px] text-white hover:opacity-90"
              loading={spinning || loading}
              disabled={!status?.available || spinning || loading}
              onClick={() => void spin()}
            >
              {spinning
                ? 'Spinning…'
                : status?.available
                  ? 'Spin free'
                  : countdown
                    ? `Next in ${countdown}`
                    : 'Come back tomorrow'}
            </Button>

            {status?.today && !spinning ? (
              <p className="text-sm font-semibold text-brand">
                Today&apos;s win: {status.today.amount} {status.today.currency}
              </p>
            ) : (
              <p className="text-xs text-[#64748b]">Prizes from 1 to 100 USDT</p>
            )}
          </div>

          {prizes.length > 0 && (
            <ul className="mt-5 grid grid-cols-4 gap-1.5">
              {prizes.map((p) => (
                <li
                  key={p.index}
                  className={cn(
                    'rounded-lg bg-[#1a232e] px-1.5 py-2 text-center',
                    landed === p.index && !spinning && 'ring-1 ring-brand',
                  )}
                >
                  <span
                    className="mx-auto mb-1 block size-2 rounded-full"
                    style={{ background: p.color }}
                  />
                  <p className="text-[10px] text-[#98A7B5]">{p.label}</p>
                  <p className="text-[11px] font-bold text-white">{p.amount}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}
