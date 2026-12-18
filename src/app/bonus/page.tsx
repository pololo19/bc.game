'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Award,
  ChevronRight,
  CreditCard,
  Crown,
  Gem,
  Gift,
  Headphones,
  Landmark,
  Lock,
  PartyPopper,
  Percent,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { cn } from '@/lib/utils'
import {
  XMAS_CODE,
  XMAS_GIFT_USDT,
  dailySpinLimit,
  depositBonusPct,
  isXmas,
} from '@/lib/xmas'

const VIP_BONUSES = [
  { label: 'Lossback', icon: RefreshCw },
  { label: 'Reload', icon: Rocket },
  { label: 'Gameplay Bonus', icon: Gift },
  { label: 'Top Player Bonus', icon: Trophy },
] as const

const VIP_PERKS = [
  {
    title: '24/7 Personal Host',
    desc: 'Always on. Always listening.',
    icon: Headphones,
  },
  {
    title: 'Zero-fee Deposits & Withdrawals',
    desc: 'No transaction fees, ever.',
    icon: ShieldCheck,
  },
  {
    title: 'Crypto Debit Card',
    desc: 'Load with crypto, spend anywhere, withdraw at any ATM.',
    icon: CreditCard,
  },
  {
    title: 'VIP-only Promotions',
    desc: 'Exclusive offers you won’t find elsewhere.',
    icon: Gem,
  },
  {
    title: 'Private Events & Invites',
    desc: 'Meetups, tournaments, and parties — in real life.',
    icon: PartyPopper,
  },
] as const

export default function BonusPage() {
  const { user, openAuth, openDeposit, openSpin, refresh, setBalance } = useSession()
  const [code, setCode] = useState('')
  const [codeNote, setCodeNote] = useState<string | null>(null)
  const [codeOk, setCodeOk] = useState(false)
  const [redeeming, setRedeeming] = useState(false)
  const xmas = isXmas()
  const depositPct = depositBonusPct()
  const spins = dailySpinLimit()

  const progressPct = user ? Math.round(user.vip.progress * 100) : 0
  const tierName = user?.vip.tier.name ?? 'Bronze I'
  const nextTierName = user?.vip.next?.name ?? 'Max Tier'

  async function handleRedeem(event: React.FormEvent) {
    event.preventDefault()
    if (!user) {
      openAuth('login')
      return
    }
    if (!code.trim() || redeeming) return
    setCodeNote(null)
    setCodeOk(false)
    setRedeeming(true)
    try {
      const res = await fetch('/api/bonus/redeem', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = await res.json()
      if (!res.ok) {
        setCodeNote(data.error ?? 'Promo code not found or already redeemed.')
        return
      }
      setCodeOk(true)
      setCodeNote(data.message ?? 'Bonus credited.')
      if (typeof data.balance === 'string' && data.currency) setBalance(data.currency, data.balance)
      toast.success(data.message ?? 'Bonus credited')
      await refresh()
    } catch {
      setCodeNote('Could not redeem that code. Try again.')
    } finally {
      setRedeeming(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1430px] px-3 py-5 sm:px-10 sm:py-7">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,1fr)]">
        {/* ======================== LEFT: REWARDS ======================== */}
        <section className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0e2340] to-[#0a182d] p-4 shadow-[0_16px_48px_rgba(0,0,0,0.35)] sm:p-6">
          <header className="mb-4 flex items-center gap-2">
            <Gift className="size-5 text-[#0dfde4]" aria-hidden />
            <h1 className="text-sm font-extrabold uppercase tracking-wider text-white">Rewards</h1>
          </header>

          {xmas && (
            <div className="xmas-panel mb-4 overflow-hidden rounded-2xl p-4 sm:p-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-[#e8c36a]">Christmas Carnival · 18 Dec – 5 Jan</p>
              <p className="mt-1 text-lg font-black tracking-tight text-white sm:text-2xl">
                Extra bonus, free spins &amp; a cash gift
              </p>
              <ul className="mt-3 grid gap-2 text-sm text-white/90 sm:grid-cols-3">
                <li className="rounded-xl bg-black/25 px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#e8c36a]">Deposit</span>
                  +{depositPct}% rewards
                </li>
                <li className="rounded-xl bg-black/25 px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#e8c36a]">Free spins</span>
                  {spins} lucky spins / day
                </li>
                <li className="rounded-xl bg-black/25 px-3 py-2">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#e8c36a]">Gift code</span>
                  {XMAS_CODE} → ${XMAS_GIFT_USDT}
                </li>
              </ul>
            </div>
          )}

          {/* Top 2 summary cards */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Level card */}
            <Link
              href="/vip"
              className="group relative flex flex-col justify-between rounded-xl border border-white/10 bg-[#081629]/85 p-4 transition-colors hover:border-[#00bae6]/45"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="grid size-11 place-items-center rounded-xl border border-[#00bae6]/35 bg-[#00bae6]/15 text-[#0dfde4]">
                    <Gem className="size-5" aria-hidden />
                  </div>
                  <div>
                    <p className="text-xs text-[#98A7B5]">Level</p>
                    <p className="text-base font-extrabold text-white">{tierName}</p>
                  </div>
                </div>
                <span className="grid size-7 place-items-center rounded-full bg-white/5 text-[#98A7B5] transition-colors group-hover:bg-[#00bae6]/20 group-hover:text-white">
                  <ChevronRight className="size-4" aria-hidden />
                </span>
              </div>

              <div className="mt-5">
                <p className="tabular text-xs font-bold text-white">{progressPct.toFixed(2)}%</p>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#162944]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00bae6] to-[#0dfde4]"
                    style={{ width: `${Math.max(4, progressPct)}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-[#98A7B5]">Next tier: {nextTierName}</p>
              </div>
            </Link>

            {/* Signup Bonus / Claimable card */}
            <div className="flex flex-col justify-between rounded-xl border border-[#00bae6]/25 bg-gradient-to-br from-[#0c2442] to-[#081629] p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#98A7B5]">Signup Bonus</p>
                  <span className="rounded-full border border-[#fcd34d]/30 bg-[#fcd34d]/10 px-2 py-0.5 text-[10px] font-bold text-[#fcd34d]">
                    Deposit $50 to Withdraw
                  </span>
                </div>
                <p className="bz-text tabular mt-1 text-3xl font-black tracking-tight">$1,000.00</p>
                <p className="mt-1 text-[11px] leading-relaxed text-[#98A7B5]">
                  Deposit at least <strong className="text-white">$50.00</strong> to unlock
                  withdrawals on your $1,000 signup bonus.
                </p>
              </div>

              <Button
                size="lg"
                className="bz-play mt-4 w-full rounded-xl font-bold text-white shadow-[0_8px_24px_rgba(0,186,230,0.28)]"
                onClick={() => (user ? openDeposit() : openAuth('register'))}
              >
                <Zap className="size-4" aria-hidden />
                {user ? 'Deposit $50 to Unlock' : 'Sign Up & Claim $1,000'}
              </Button>
            </div>
          </div>

          {/* Realtime */}
          <div className="mt-6">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#98A7B5]">
              Realtime
            </h2>
            <div className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-[#081629]/80">
              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#fcd34d]/15 text-[#fcd34d]">
                    <Landmark className="size-4" aria-hidden />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">Instant Rakeback</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#98A7B5]">
                        f(x)
                      </span>
                    </div>
                    <p className="text-xs text-[#98A7B5]">
                      Play any Bonenza original and earn instant rakeback.
                    </p>
                  </div>
                </div>
                <span className="tabular shrink-0 text-sm font-extrabold text-[#0dfde4]">$0.00</span>
              </div>

              <div className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#00bae6]/15 text-[#0dfde4]">
                    <Percent className="size-4" aria-hidden />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">Deposit Rakeback</span>
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-[#98A7B5]">
                        f(x)
                      </span>
                    </div>
                    <p className="text-xs text-[#98A7B5]">
                      Deposit more, play more, unlock higher rewards.
                    </p>
                  </div>
                </div>
                <span className="tabular shrink-0 text-sm font-extrabold text-[#0dfde4]">$0.00</span>
              </div>
            </div>
          </div>

          {/* Recurring */}
          <div className="mt-6">
            <h2 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-[#98A7B5]">
              Recurring
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#081629]/80 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f59e0b]/15 text-[#fcd34d]">
                    <Award className="size-4" aria-hidden />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Level Up Bonus</p>
                    <p className="text-xs text-[#98A7B5]">Available on reaching the next level.</p>
                  </div>
                </div>
                <span className="tabular shrink-0 text-xs font-bold text-[#0dfde4]">$0.00</span>
              </div>

              <button
                type="button"
                onClick={() => (user ? openSpin() : openAuth('login'))}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#00bae6]/30 bg-[#0c2442]/90 px-4 py-3.5 text-left transition-colors hover:border-[#0dfde4]/60"
              >
                <div className="flex items-center gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#00bae6]/20 text-xs font-black text-[#0dfde4]">
                    D
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-bold text-white">Daily Lucky Spin</p>
                      <Sparkles className="size-3.5 text-[#fcd34d]" aria-hidden />
                    </div>
                    <p className="text-xs text-[#98A7B5]">
                      {xmas
                        ? `${spins} free spins each UTC day during Xmas · up to 100 USDT.`
                        : 'Free spin every UTC day · up to 100 USDT.'}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-bold text-[#0dfde4]">Spin</span>
              </button>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#081629]/80 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#fb923c]/15 text-xs font-black text-[#fb923c]">
                    W
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Weekly Bonus</p>
                    <p className="text-xs text-[#98A7B5]">Drops every Friday UTC.</p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-semibold text-[#98A7B5]">In Progress</span>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#081629]/80 px-4 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#a78bfa]/15 text-xs font-black text-[#a78bfa]">
                    M
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Monthly Bonus</p>
                    <p className="text-xs text-[#98A7B5]">Drops every 15th UTC.</p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-semibold text-[#98A7B5]">In Progress</span>
              </div>
            </div>
          </div>

          {/* Redeem code */}
          <form onSubmit={handleRedeem} className="mt-5 flex flex-col gap-2 sm:flex-row">
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setCodeNote(null)
              }}
              placeholder={xmas ? `Try ${XMAS_CODE}` : 'Enter bonus code here...'}
              aria-label="Bonus code"
              className="h-11 flex-1 rounded-xl border border-white/10 bg-[#071426] px-4 text-sm text-white outline-none placeholder:text-[#64748b] focus:border-[#00bae6]"
            />
            <Button
              type="submit"
              variant="secondary"
              className={cn(
                'h-11 shrink-0 rounded-xl border border-white/10 bg-[#122a49] px-5 text-sm font-bold text-white hover:bg-[#193860]',
              )}
            >
              <Ticket className="size-4 text-[#0dfde4]" aria-hidden />
              {redeeming ? 'Redeeming…' : 'Redeem'}
            </Button>
          </form>
          {codeNote && (
            <p className={cn('mt-2 text-xs', codeOk ? 'text-[#0dfde4]' : 'text-[#98A7B5]')}>{codeNote}</p>
          )}
        </section>

        {/* ======================== RIGHT: VIP ======================== */}
        <aside className="rounded-2xl border border-white/10 bg-gradient-to-b from-[#0e2340] to-[#0a182d] p-4 shadow-[0_16px_48px_rgba(0,0,0,0.35)] sm:p-6">
          <header className="mb-4 flex items-center gap-2">
            <Crown className="size-5 text-[#fcd34d]" aria-hidden />
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-white">VIP</h2>
          </header>

          {/* VIP greeting hero */}
          <div className="relative overflow-hidden rounded-xl border border-[#00bae6]/25 bg-gradient-to-br from-[#102c50] via-[#0b1f3b] to-[#071528] p-5">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-[#00bae6]/20 blur-2xl"
            />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <p className="text-lg font-extrabold leading-snug text-white">
                  Good day,{' '}
                  <span className="bz-text">{user?.username ?? 'Player'}</span>
                </p>
                <p className="text-lg font-extrabold leading-snug text-white">
                  We watch. We reach out.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#98A7B5]">
                  Active players, loyal grinders, high rollers. We find our people.
                </p>
              </div>
              <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-[#0dfde4]/35 bg-[#0dfde4]/10 text-[#0dfde4]">
                <Gem className="size-5" aria-hidden />
              </div>
            </div>
          </div>

          {/* VIP Bonus unlocks */}
          <div className="mt-6">
            <p className="text-xs font-bold uppercase tracking-wider text-white">Bonus</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#98A7B5]">
              <Lock className="size-3.5" aria-hidden />
              Opens up when you make it in
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {VIP_BONUSES.map(({ label, icon: Icon }) => (
                <div
                  key={label}
                  className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#081629]/85 px-3.5 py-3 text-xs font-bold text-white"
                >
                  <Icon className="size-4 shrink-0 text-[#0dfde4]" aria-hidden />
                  <span className="truncate">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* VIP Perks */}
          <div className="mt-6">
            <p className="text-xs font-bold uppercase tracking-wider text-white">Perks</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#98A7B5]">
              <Lock className="size-3.5" aria-hidden />
              What VIP actually feels like
            </p>
            <ul className="mt-3 space-y-2.5">
              {VIP_PERKS.map(({ title, desc, icon: Icon }) => (
                <li
                  key={title}
                  className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#081629]/85 px-3.5 py-3"
                >
                  <Icon className="mt-0.5 size-4 shrink-0 text-[#0dfde4]" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white">{title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#98A7B5]">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  )
}
