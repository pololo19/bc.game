'use client'

import Link from 'next/link'
import { Gift, Ticket, Zap } from 'lucide-react'
import { useSession } from '@/store/session'
import {
  XMAS_CODE,
  XMAS_GIFT_USDT,
  dailySpinLimit,
  depositBonusPct,
  isXmas,
} from '@/lib/xmas'

function TickerSegment({ pct, spins }: { pct: number; spins: number }) {
  return (
    <span className="xmas-ticker-item">
      <img src="/img/xmas-snowflake.png" alt="" className="xmas-ticker-flake" />
      <img src="/img/xmas-gift-box.png" alt="" className="xmas-ticker-gift" />
      <span className="xmas-ticker-title">Christmas Carnival</span>
      <span className="xmas-ticker-rule" aria-hidden />
      <span className="xmas-ticker-bonus">+{pct}% Deposit Bonus</span>
      <span className="xmas-ticker-rule xmas-ticker-rule-lg" aria-hidden />
      <span className="xmas-ticker-spins">{spins} Free Spins / Day</span>
      <span className="xmas-ticker-code">
        {XMAS_CODE}
        <span>|</span>${XMAS_GIFT_USDT}
      </span>
      <span className="xmas-ticker-cta">Claim Bonus →</span>
      <img src="/img/xmas-snowflake.png" alt="" className="xmas-ticker-flake xmas-ticker-flake-end" />
    </span>
  )
}

export function XmasTicker() {
  if (!isXmas()) return null
  const pct = depositBonusPct()
  const spins = dailySpinLimit()
  const copies = [0, 1, 2, 3]
  return (
    <Link href="/bonus" aria-label="Open Christmas Carnival bonuses" className="xmas-ticker">
      <img src="/img/xmas-ticker-bg.png" alt="" className="xmas-ticker-bg" />
      <span className="xmas-ticker-mask">
        <span className="xmas-ticker-track">
          {copies.map((i) => (
            <TickerSegment key={i} pct={pct} spins={spins} />
          ))}
          {copies.map((i) => (
            <TickerSegment key={`dup-${i}`} pct={pct} spins={spins} />
          ))}
        </span>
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
    <section className="xmas-home-strip relative mt-3 overflow-hidden rounded-2xl sm:mt-4">
      <div className="relative flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:gap-5 sm:px-5 sm:py-3.5 lg:gap-8 lg:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          <img
            src="/img/xmas-modal-gift.png"
            alt=""
            className="h-[72px] w-auto shrink-0 object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.4)] sm:h-[92px] lg:h-[108px]"
          />
          <div className="min-w-0">
            <p className="inline-flex items-center rounded-full border border-[#e8c36a]/45 bg-[#e8c36a]/10 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-[0.16em] text-[#e8c36a] sm:text-[10px] sm:tracking-[0.2em]">
              Limited · 18 Dec – 5 Jan
            </p>
            <h2 className="mt-1 text-lg font-black tracking-tight text-white sm:text-2xl lg:text-[28px]">
              Christmas Carnival
            </h2>
            <p className="mt-0.5 hidden text-sm text-white/65 lg:block">
              Extra deposit bonus, extra free spins, and a cash gift — tap a tile and claim it.
            </p>
          </div>
        </div>
        <div className="grid w-full grid-cols-3 gap-1.5 sm:w-auto sm:min-w-[20rem] sm:gap-2 lg:min-w-[28rem] lg:gap-2.5">
          <button
            type="button"
            onClick={() => (user ? openDeposit() : openAuth('login'))}
            className="xmas-tile-gold flex items-center gap-1.5 rounded-xl px-2 py-2 text-left transition hover:brightness-110 sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-2.5"
          >
            <Zap className="size-4 shrink-0 sm:size-5" />
            <span>
              <span className="block text-[8px] font-black uppercase tracking-wider opacity-80 sm:text-[10px]">Deposit</span>
              <span className="text-sm font-black leading-none sm:text-base">+{pct}%</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => (user ? openSpin() : openAuth('login'))}
            className="xmas-tile flex items-center gap-1.5 rounded-xl px-2 py-2 text-left text-white transition hover:bg-white/[0.08] sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-2.5"
          >
            <Gift className="size-4 shrink-0 text-[#e8c36a] sm:size-5" />
            <span>
              <span className="block text-[8px] font-black uppercase tracking-wider text-[#e8c36a] sm:text-[10px]">Spins</span>
              <span className="text-sm font-black leading-none sm:text-base">{spins} / day</span>
            </span>
          </button>
          <Link
            href="/bonus"
            className="xmas-tile-emerald flex items-center gap-1.5 rounded-xl px-2 py-2 text-left transition hover:brightness-110 sm:gap-2 sm:rounded-2xl sm:px-3 sm:py-2.5"
          >
            <Ticket className="size-4 shrink-0 text-[#bbf7d0] sm:size-5" />
            <span>
              <span className="block text-[8px] font-black uppercase tracking-wider text-[#bbf7d0] sm:text-[10px]">Code</span>
              <span className="text-[11px] font-black leading-none sm:text-base">
                {XMAS_CODE}
                <span className="hidden lg:inline"> · ${XMAS_GIFT_USDT}</span>
              </span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  )
}
