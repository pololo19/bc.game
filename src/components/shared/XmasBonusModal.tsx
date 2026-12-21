'use client'

import { useEffect, useState, type MouseEvent, type PointerEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Volume2, VolumeX, X } from 'lucide-react'
import { useSession } from '@/store/session'
import {
  initXmasAudio,
  isXmasAudioMuted,
  isXmasMusicPlaying,
  playXmasSfx,
  setXmasAudioMuted,
  startXmasMusic,
  stopXmasMusic,
  subscribeXmasAudio,
  unlockXmasAudio,
} from '@/lib/xmas-audio'
import {
  XMAS_CODE,
  XMAS_GIFT_USDT,
  dailySpinLimit,
  depositBonusPct,
  isXmas,
} from '@/lib/xmas'

export function XmasBonusModal() {
  const [open, setOpen] = useState(false)
  const [muted, setMuted] = useState(false)
  const [playing, setPlaying] = useState(false)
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
    const timer = window.setTimeout(() => setOpen(true), 900)
    return () => window.clearTimeout(timer)
    // Once per full page load / refresh — not on client-side route changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!open) return
    initXmasAudio()
    setMuted(isXmasAudioMuted())
    setPlaying(isXmasMusicPlaying())
    const unsub = subscribeXmasAudio(() => {
      setMuted(isXmasAudioMuted())
      setPlaying(isXmasMusicPlaying())
    })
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
      unsub()
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
      stopXmasMusic()
    }
  }, [open])

  function dismiss() {
    stopXmasMusic()
    setOpen(false)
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

  function toggleMute(event: MouseEvent | PointerEvent) {
    event.preventDefault()
    event.stopPropagation()
    const shouldMute = isXmasMusicPlaying() && !isXmasAudioMuted()
    setXmasAudioMuted(shouldMute)
    setMuted(shouldMute)
    setPlaying(!shouldMute)
    setNeedsGesture(false)
    if (!shouldMute) playXmasSfx('sparkle')
  }

  function onCardPointer(event: PointerEvent) {
    if ((event.target as HTMLElement | null)?.closest('button, a')) return
    if (!needsGesture || muted) return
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
        className="xmas-modal relative w-full max-w-[460px] overflow-hidden rounded-[24px] text-white sm:rounded-[32px]"
        onPointerDown={onCardPointer}
      >
        <div className="xmas-modal-snow" aria-hidden>
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} style={{ ['--i' as string]: i }} />
          ))}
        </div>

        <div className="relative z-[2] px-3.5 pb-5 pt-3 sm:px-7 sm:pb-7 sm:pt-4">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onPointerDown={toggleMute}
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
              }}
              aria-label={playing && !muted ? 'Mute Christmas music' : 'Unmute Christmas music'}
              className="xmas-modal-icon grid size-9 shrink-0 place-items-center rounded-full sm:size-10"
            >
              {playing && !muted ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </button>
            <p className="xmas-modal-chip mx-auto inline-flex h-9 max-w-[58%] items-center truncate rounded-full px-2.5 text-[9px] font-bold uppercase tracking-[0.14em] sm:h-10 sm:max-w-none sm:px-4 sm:text-[11px] sm:tracking-[0.18em]">
              🎄 Limited · 18 Dec – 5 Jan
            </p>
            <button
              type="button"
              onClick={close}
              aria-label="Close Christmas bonus"
              className="xmas-modal-icon grid size-9 shrink-0 place-items-center rounded-full text-white/85 hover:text-white sm:size-10"
            >
              <X className="size-4" />
            </button>
          </div>

          <img
            src="/img/xmas-modal-gift.png"
            alt=""
            className="mx-auto mt-2 h-[110px] w-auto object-contain drop-shadow-[0_18px_30px_rgba(0,0,0,0.45)] sm:mt-3 sm:h-[168px]"
          />

          <h2 id="xmas-bonus-title" className="mt-1 text-center text-[24px] font-black leading-none tracking-tight sm:text-[34px]">
            Christmas Carnival
          </h2>
          <p className="mx-auto mt-2 max-w-[340px] text-center text-[13px] leading-relaxed text-white/70 sm:mt-3 sm:text-[14px]">
            Welcome gift, extra deposit match, and daily free spins — claim before the carnival ends.
          </p>
          {needsGesture && !muted && (
            <p className="mt-2 text-center text-[13px] font-semibold text-[#e8c36a]">
              👉 Tap anywhere to play music
            </p>
          )}

          <div className="mt-4 grid grid-cols-3 gap-1.5 sm:mt-5 sm:gap-2.5">
            <button type="button" onClick={deposit} className="xmas-modal-gold rounded-2xl px-1.5 py-2.5 text-center transition hover:brightness-110 sm:px-2 sm:py-3.5">
              <span className="block text-[9px] font-black uppercase tracking-[0.14em] opacity-80 sm:text-[10px] sm:tracking-[0.16em]">Deposit</span>
              <span className="mt-1 block text-lg font-black leading-none sm:text-[22px]">+{pct}%</span>
            </button>
            <button type="button" onClick={spins} className="xmas-modal-mid rounded-2xl px-1.5 py-2.5 text-center transition hover:bg-white/[0.06] sm:px-2 sm:py-3.5">
              <span className="block text-[9px] font-black uppercase tracking-[0.14em] text-[#e8c36a] sm:text-[10px] sm:tracking-[0.16em]">Spins</span>
              <span className="mt-1 block text-lg font-black leading-none sm:text-[22px]">{spinsPerDay}/day</span>
            </button>
            <Link
              href="/bonus"
              onClick={() => {
                playXmasSfx('sparkle')
                stopXmasMusic()
              }}
              className="xmas-modal-green rounded-2xl px-1.5 py-2.5 text-center transition hover:brightness-110 sm:px-2 sm:py-3.5"
            >
              <span className="block text-[9px] font-black uppercase tracking-[0.14em] text-[#bbf7d0] sm:text-[10px] sm:tracking-[0.16em]">Code</span>
              <span className="mt-1 block text-[13px] font-black leading-none sm:text-[15px]">{XMAS_CODE}</span>
            </Link>
          </div>

          <div className="mx-auto mt-5 h-px w-[88%] bg-gradient-to-r from-transparent via-[#e8c36a]/70 to-transparent" />
          <p className="mt-3 text-center text-[12px] font-bold uppercase tracking-[0.2em] text-[#e8c36a]">
            Redeem {XMAS_CODE} for ${XMAS_GIFT_USDT} USDT
          </p>

          <button
            type="button"
            onClick={claim}
            className="xmas-modal-cta xmas-sheen mt-4 h-11 w-full rounded-full text-[15px] font-black tracking-wide sm:h-[52px] sm:text-[16px]"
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
