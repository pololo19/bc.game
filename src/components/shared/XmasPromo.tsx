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
      className="xmas-ticker xmas-sheen relative z-[21] flex h-9 shrink-0 items-center overflow-hidden text-[12px] font-semibold tracking-wide"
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
    <section className="xmas-panel relative mt-4 overflow-hidden rounded-2xl px-5 py-4 sm:px-6">
      <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-[#e8c36a]/40 bg-[#e8c36a]/10 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-[0.22em] text-[#e8c36a]">
            <Sparkles className="size-3" />
            Limited · 18 Dec – 5 Jan
          </p>
          <h2 className="mt-1.5 text-xl font-black tracking-tight text-white sm:text-2xl">Christmas Carnival</h2>
          <p className="mt-1 max-w-xl text-sm text-white/65">
            Extra deposit bonus, extra free spins, and a cash gift — tap a tile and claim it.
          </p>
        </div>
        <div className="grid w-full gap-2 sm:grid-cols-3 lg:w-auto lg:min-w-[32rem]">
          <button
            type="button"
            onClick={() => (user ? openDeposit() : openAuth('login'))}
            className="xmas-tile-gold flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:brightness-110"
          >
            <Zap className="size-5 shrink-0" />
            <span>
              <span className="block text-[10px] font-black uppercase tracking-wider opacity-80">Deposit bonus</span>
              <span className="text-base font-black leading-tight">+{pct}%</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => (user ? openSpin() : openAuth('login'))}
            className="xmas-tile flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-white transition hover:bg-white/[0.08]"
          >
            <Gift className="size-5 shrink-0 text-[#e8c36a]" />
            <span>
              <span className="block text-[10px] font-black uppercase tracking-wider text-[#e8c36a]">Free spins</span>
              <span className="text-base font-black leading-tight">{spins} / day</span>
            </span>
          </button>
          <Link
            href="/bonus"
            className="xmas-tile-emerald flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:brightness-110"
          >
            <Ticket className="size-5 shrink-0 text-[#bbf7d0]" />
            <span>
              <span className="block text-[10px] font-black uppercase tracking-wider text-[#bbf7d0]">Gift code</span>
              <span className="text-base font-black leading-tight">
                {XMAS_CODE} · ${XMAS_GIFT_USDT}
              </span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  )
}
