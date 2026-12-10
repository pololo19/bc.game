import type { Metadata } from 'next'
import { Droplets, ShieldCheck, Sparkles } from 'lucide-react'
import { LotteryRoom } from '@/components/lottery/LotteryRoom'

export const metadata: Metadata = { title: 'Lottery' }

export default function LotteryPage() {
  return (
    <div className="mx-auto w-full max-w-[1430px] space-y-6 px-3 py-4 sm:px-10 sm:py-6">
      <header className="relative overflow-hidden rounded-2xl border border-[#00bae6]/20 bg-gradient-to-r from-[#0d284b] via-[#0b1f3c] to-[#081529] px-5 py-6 shadow-[0_16px_48px_rgba(0,0,0,0.35)] sm:px-8 sm:py-7">
        {/* Ocean caustic ambient glows */}
        <div
          aria-hidden
          className="pointer-events-none absolute -left-16 -top-20 size-64 rounded-full bg-[#00bae6]/20 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-24 right-10 size-72 rounded-full bg-[#0dfde4]/10 blur-3xl"
        />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#0dfde4]/30 bg-[#0dfde4]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#0dfde4]">
              <Droplets className="size-3.5" aria-hidden />
              Bonenza Ocean Lottery
            </span>
            <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              Pick 5 Drops. Win Up To{' '}
              <span className="bz-text">56,435×</span>
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#98A7B5]">
              Every prize is a fixed multiple of your ticket price — your payout never shrinks with
              the crowd. Each draw is sealed with a cryptographic seed before the first drop is
              claimed.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 md:flex-col md:items-end">
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#071426]/75 px-3.5 py-2 text-xs font-semibold text-[#e2e8f0]">
              <Sparkles className="size-4 text-[#fcd34d]" aria-hidden />
              <span>99.00% Fixed RTP</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#071426]/75 px-3.5 py-2 text-xs font-semibold text-[#e2e8f0]">
              <ShieldCheck className="size-4 text-[#0dfde4]" aria-hidden />
              <span>Provably Fair Draws</span>
            </div>
          </div>
        </div>
      </header>

      <LotteryRoom />
    </div>
  )
}
