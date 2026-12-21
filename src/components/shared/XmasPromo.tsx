'use client'

import Link from 'next/link'
import { Gift, Sparkles, Ticket, Zap } from 'lucide-react'
import { useSession } from '@/store/session'
import {
  XMAS_CODE,
  XMAS_GIFT_USDT,
  dailySpinLimit,
  depositBonusPct,
  isXmas,
} from '@/lib/xmas'

export function XmasTicker() {
  if (!isXmas()) return null
  const pct = depositBonusPct()
  const spins = dailySpinLimit()
  const line = `🎄 Christmas Carnival  ·  +${pct}% deposit  ·  ${spins} free spins / day  ·  code ${XMAS_CODE} → $${XMAS_GIFT_USDT}  ·  Claim on Bonus`
  return (
    <Link
      href="/bonus"
      aria-label="Open Christmas Carnival bonuses"
      className="xmas-ticker xmas-sheen relative z-[21] flex h-8 shrink-0 items-center overflow-hidden text-[11px] font-semibold tracking-wide sm:h-9 sm:text-[12px]"
    >
      <span className="xmas-ticker-track flex w-max items-center gap-10 whitespace-nowrap px-6">
        <span>{line}</span>
        <span aria-hidden>{line}</span>
      </span>
    </Link>
  )
}

export function XmasHomeStrip() {
  const user = useSession((s) => s.user)
  const openAuth = useSession((s) => s.openAuth)
  const openDeposit = useSession((s) => s.openDeposit)
  const openSpin = useSession((s) => s.openSpin)
  if (!isXmas()) return null
  const pct = depositBonusPct()
  const spins = dailySpinLimit()

  return (
    <section className="xmas-panel relative mt-3 overflow-hidden rounded-2xl px-3 py-3 sm:mt-4 sm:px-6 sm:py-4">
      <div className="relative flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-[#e8c36a]/40 bg-[#e8c36a]/10 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[0.18em] text-[#e8c36a] sm:text-[10px] sm:tracking-[0.22em]">
            <Sparkles className="size-3" />
            Limited · 18 Dec – 5 Jan
          </p>
          <h2 className="mt-1 text-lg font-black tracking-tight text-white sm:mt-1.5 sm:text-2xl">Christmas Carnival</h2>
          <p className="mt-0.5 hidden max-w-xl text-sm text-white/65 sm:mt-1 sm:block">
            Extra deposit bonus, extra free spins, and a cash gift — tap a tile and claim it.
          </p>
        </div>
        <div className="grid w-full grid-cols-3 gap-1.5 sm:gap-2 lg:w-auto lg:min-w-[32rem]">
          <button
            type="button"
            onClick={() => (user ? openDeposit() : openAuth('login'))}
            className="xmas-tile-gold flex flex-col items-start gap-0.5 rounded-xl px-2 py-2 text-left transition hover:brightness-110 sm:flex-row sm:items-center sm:gap-2.5 sm:px-3 sm:py-2.5"
          >
            <Zap className="size-4 shrink-0 sm:size-5" />
            <span>
              <span className="block text-[9px] font-black uppercase tracking-wider opacity-80 sm:text-[10px]">Deposit</span>
              <span className="text-sm font-black leading-tight sm:text-base">+{pct}%</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => (user ? openSpin() : openAuth('login'))}
            className="xmas-tile flex flex-col items-start gap-0.5 rounded-xl px-2 py-2 text-left text-white transition hover:bg-white/[0.08] sm:flex-row sm:items-center sm:gap-2.5 sm:px-3 sm:py-2.5"
          >
            <Gift className="size-4 shrink-0 text-[#e8c36a] sm:size-5" />
            <span>
              <span className="block text-[9px] font-black uppercase tracking-wider text-[#e8c36a] sm:text-[10px]">Spins</span>
              <span className="text-sm font-black leading-tight sm:text-base">{spins} / day</span>
            </span>
          </button>
          <Link
            href="/bonus"
            className="xmas-tile-emerald flex flex-col items-start gap-0.5 rounded-xl px-2 py-2 text-left transition hover:brightness-110 sm:flex-row sm:items-center sm:gap-2.5 sm:px-3 sm:py-2.5"
          >
            <Ticket className="size-4 shrink-0 text-[#bbf7d0] sm:size-5" />
            <span>
              <span className="block text-[9px] font-black uppercase tracking-wider text-[#bbf7d0] sm:text-[10px]">Code</span>
              <span className="text-[11px] font-black leading-tight sm:text-base">
                {XMAS_CODE}
                <span className="hidden sm:inline"> · ${XMAS_GIFT_USDT}</span>
              </span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  )
}
