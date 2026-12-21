'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Volume2, VolumeX, X } from 'lucide-react'
import { useSession } from '@/store/session'
import {
  initXmasAudio,
  isXmasAudioMuted,
  playXmasSfx,
  setXmasAudioMuted,
  startXmasMusic,
  stopXmasMusic,
  unlockXmasAudio,
} from '@/lib/xmas-audio'
import {
  XMAS_CODE,
  XMAS_GIFT_USDT,
  dailySpinLimit,
  depositBonusPct,
  isXmas,
} from '@/lib/xmas'

const STORAGE_KEY = 'bc:xmas-modal-2026'

export function XmasBonusModal() {
  const [open, setOpen] = useState(false)
  const [muted, setMuted] = useState(false)
  const [needsGesture, setNeedsGesture] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const user = useSession((s) => s.user)
  const openAuth = useSession((s) => s.openAuth)
  const openDeposit = useSession((s) => s.openDeposit)
  const openSpin = useSession((s) => s.openSpin)

  useEffect(() => {
    if (!isXmas()) return
    if (pathname?.startsWith('/admin')) return
    try {
      if (sessionStorage.getItem(STORAGE_KEY) === '1') return
    } catch {
      /* still show once this mount */
    }
    const timer = window.setTimeout(() => setOpen(true), 900)
    return () => window.clearTimeout(timer)
  }, [pathname])

  useEffect(() => {
    if (!open) return
    initXmasAudio()
    setMuted(isXmasAudioMuted())
    playXmasSfx('whoosh')
    window.setTimeout(() => playXmasSfx('open'), 180)
    void startXmasMusic().then((ok) => {
      if (!ok && !isXmasAudioMuted()) setNeedsGesture(true)
    })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
      stopXmasMusic()
    }
  }, [open])

  function dismiss() {
    stopXmasMusic()
    setOpen(false)
    try {
      sessionStorage.setItem(STORAGE_KEY, '1')
    } catch {
      /* ignore */
    }
  }

  function close() {
    playXmasSfx('click')
    dismiss()
  }

  function claim() {
    playXmasSfx('claim')
    window.setTimeout(() => {
      dismiss()
      if (user) router.push('/bonus')
      else openAuth('register')
    }, 280)
  }

  function deposit() {
    playXmasSfx('sparkle')
    window.setTimeout(() => {
      dismiss()
      if (user) openDeposit()
      else openAuth('register')
    }, 160)
  }

  function spins() {
    playXmasSfx('sparkle')
    window.setTimeout(() => {
      dismiss()
      if (user) openSpin()
      else openAuth('register')
    }, 160)
  }

  function toggleMute() {
    const next = !muted
    setXmasAudioMuted(next)
    setMuted(next)
    setNeedsGesture(false)
    if (!next) playXmasSfx('sparkle')
  }

  function onCardPointer() {
    if (!needsGesture) return
    setNeedsGesture(false)
    unlockXmasAudio()
  }

  if (!open || !isXmas()) return null

  const pct = depositBonusPct()
  const spinsPerDay = dailySpinLimit()

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4">
      <div className="absolute inset-0 bg-[#050a08]/78 backdrop-blur-[3px]" onClick={close} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="xmas-bonus-title"
        className="xmas-modal relative w-full max-w-[460px] overflow-hidden rounded-[32px] text-white"
        onPointerDown={onCardPointer}
      >
        <div className="xmas-modal-snow" aria-hidden>
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} style={{ ['--i' as string]: i }} />
          ))}
        </div>

        <div className="relative z-[2] px-5 pb-7 pt-4 sm:px-7">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute Christmas music' : 'Mute Christmas music'}
              className="xmas-modal-icon grid size-10 shrink-0 place-items-center rounded-full"
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            <p className="xmas-modal-chip mx-auto inline-flex h-10 items-center rounded-full px-4 text-[11px] font-bold uppercase tracking-[0.18em]">
              🎄 Limited · 18 Dec – 5 Jan
            </p>
            <button
              type="button"
              onClick={close}
              aria-label="Close Christmas bonus"
              className="xmas-modal-icon grid size-10 shrink-0 place-items-center rounded-full text-white/85 hover:text-white"
            >
              <X className="size-4" />
            </button>
          </div>

          <img
            src="/img/xmas-modal-gift.png"
            alt=""
            className="mx-auto mt-3 h-[148px] w-auto object-contain drop-shadow-[0_18px_30px_rgba(0,0,0,0.45)] sm:h-[168px]"
          />

          <h2 id="xmas-bonus-title" className="mt-1 text-center text-[30px] font-black leading-none tracking-tight sm:text-[34px]">
            Christmas Carnival
          </h2>
          <p className="mx-auto mt-3 max-w-[340px] text-center text-[14px] leading-relaxed text-white/70">
            Welcome gift, extra deposit match, and daily free spins — claim before the carnival ends.
          </p>
          {needsGesture && !muted && (
            <p className="mt-2 text-center text-[13px] font-semibold text-[#e8c36a]">
              👉 Tap anywhere to play music
            </p>
          )}

          <div className="mt-5 grid grid-cols-3 gap-2.5">
            <button type="button" onClick={deposit} className="xmas-modal-gold rounded-2xl px-2 py-3.5 text-center transition hover:brightness-110">
              <span className="block text-[10px] font-black uppercase tracking-[0.16em] opacity-80">Deposit</span>
              <span className="mt-1 block text-[22px] font-black leading-none">+{pct}%</span>
            </button>
            <button type="button" onClick={spins} className="xmas-modal-mid rounded-2xl px-2 py-3.5 text-center transition hover:bg-white/[0.06]">
              <span className="block text-[10px] font-black uppercase tracking-[0.16em] text-[#e8c36a]">Spins</span>
              <span className="mt-1 block text-[22px] font-black leading-none">{spinsPerDay}/day</span>
            </button>
            <Link
              href="/bonus"
              onClick={() => {
                playXmasSfx('sparkle')
                stopXmasMusic()
                try {
                  sessionStorage.setItem(STORAGE_KEY, '1')
                } catch {
                  /* ignore */
                }
              }}
              className="xmas-modal-green rounded-2xl px-2 py-3.5 text-center transition hover:brightness-110"
            >
              <span className="block text-[10px] font-black uppercase tracking-[0.16em] text-[#bbf7d0]">Code</span>
              <span className="mt-1 block text-[15px] font-black leading-none">{XMAS_CODE}</span>
            </Link>
          </div>

          <div className="mx-auto mt-5 h-px w-[88%] bg-gradient-to-r from-transparent via-[#e8c36a]/70 to-transparent" />
          <p className="mt-3 text-center text-[12px] font-bold uppercase tracking-[0.2em] text-[#e8c36a]">
            Redeem {XMAS_CODE} for ${XMAS_GIFT_USDT} USDT
          </p>

          <button
            type="button"
            onClick={claim}
            className="xmas-modal-cta xmas-sheen mt-4 h-[52px] w-full rounded-full text-[16px] font-black tracking-wide"
          >
            Claim ${XMAS_GIFT_USDT} Christmas bonus
          </button>
          <button
            type="button"
            onClick={close}
            className="mt-3 w-full py-1.5 text-[15px] font-semibold text-white/45 transition hover:text-white/70"
          >
            Maybe later
          </button>
        </div>
      </div>
    </div>
  )
}
