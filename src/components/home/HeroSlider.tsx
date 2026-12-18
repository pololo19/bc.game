'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useSession } from '@/store/session'
import { cn } from '@/lib/utils'
import { XMAS_CODE, XMAS_GIFT_USDT, depositBonusPct, isXmas } from '@/lib/xmas'

const INTERVAL_MS = 6500

function Badge({ children }: { children: ReactNode }) {
  return (
    <p className="inline-flex rounded-full border border-brand/35 bg-brand/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.22em] text-brand">
      {children}
    </p>
  )
}

export function HeroSlider() {
  const user = useSession((s) => s.user)
  const openAuth = useSession((s) => s.openAuth)
  const openDeposit = useSession((s) => s.openDeposit)
  const openSpin = useSession((s) => s.openSpin)
  const xmas = isXmas()
  const pct = depositBonusPct()

  const slides: { key: string; image: string; overlay: ReactNode }[] = [
    {
      key: 'crash',
      image: '/img/hero-crash-play.jpg',
      overlay: (
        <div className="max-w-xl [text-shadow:0_2px_24px_rgba(0,0,0,0.55)]">
          <Badge>Originals</Badge>
          <p className="mt-4 text-lg font-bold tracking-wide text-white sm:text-2xl">CRASH IS LIVE</p>
          <h2 className="mt-1 text-[2.15rem] font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
            Cash out <span className="text-brand">before the</span>
            <br />
            bust
          </h2>
          <p className="mt-3 max-w-md text-sm text-white/70">Provably fair. Crowd in every round. 1% house edge.</p>
          <Link href="/game/crash" className="bz-play mt-6 inline-flex items-center rounded-xl px-7 py-3 text-sm">
            Play Crash
          </Link>
        </div>
      ),
    },
    {
      key: 'signup',
      image: '/img/hero-signup-bonus.jpg',
      overlay: user ? (
        <div className="max-w-xl [text-shadow:0_2px_24px_rgba(0,0,0,0.55)]">
          <Badge>Welcome back</Badge>
          <p className="mt-4 text-lg font-bold tracking-wide text-white sm:text-2xl">FIRST DEPOSIT BONUS</p>
          <h2 className="mt-1 text-[2.15rem] font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
            +{pct}% <span className="text-brand">rewards</span>
          </h2>
          <p className="mt-3 max-w-md text-sm text-white/70">Hi {user.username} — top up and keep the carnival extras.</p>
          <button type="button" onClick={() => openDeposit()} className="bz-play mt-6 inline-flex items-center rounded-xl px-7 py-3 text-sm">
            Deposit & Play
          </button>
        </div>
      ) : (
        <div className="max-w-xl [text-shadow:0_2px_24px_rgba(0,0,0,0.55)]">
          <Badge>Welcome</Badge>
          <p className="mt-4 text-lg font-bold tracking-wide text-white sm:text-2xl">
            SIGN UP &amp; <span className="text-brand">GET REWARD</span>
          </p>
          <h2 className="mt-1 text-[2.15rem] font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
            UP TO <span className="text-brand">$20,000.00</span>
          </h2>
          <p className="mt-3 max-w-md text-sm text-white/70">Instant crypto. Provably fair originals.</p>
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => openAuth('register')} className="bz-signup rounded-xl px-7 py-3 text-sm">
              Sign up now
            </button>
            <button
              type="button"
              onClick={() => openAuth('login')}
              className="rounded-xl border border-white/15 bg-black/25 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm hover:bg-black/40"
            >
              Sign in
            </button>
          </div>
        </div>
      ),
    },
    ...(xmas
      ? [
          {
            key: 'xmas-bonus',
            image: '/img/xmas-hero-bonus.jpg',
            overlay: (
              <div className="max-w-xl [text-shadow:0_2px_24px_rgba(0,0,0,0.55)]">
                <Badge>Christmas Carnival</Badge>
                <p className="mt-4 text-lg font-bold tracking-wide text-white sm:text-2xl">XMAS DEPOSIT BONUS</p>
                <h2 className="mt-1 text-[2.15rem] font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
                  Extra <span className="text-brand">+{pct}%</span>
                  <br />
                  rewards
                </h2>
                <p className="mt-3 max-w-md text-sm text-white/70">Claim in one tap through 5 Jan.</p>
                <button
                  type="button"
                  onClick={() => (user ? openDeposit() : openAuth('login'))}
                  className="bz-play mt-6 inline-flex items-center rounded-xl px-7 py-3 text-sm"
                >
                  Claim +{pct}%
                </button>
              </div>
            ),
          },
          {
            key: 'xmas-spins',
            image: '/img/xmas-hero-spins.jpg',
            overlay: (
              <div className="max-w-xl [text-shadow:0_2px_24px_rgba(0,0,0,0.55)]">
                <Badge>3× Lucky Spin</Badge>
                <p className="mt-4 text-lg font-bold tracking-wide text-white sm:text-2xl">FREE SPINS EVERY DAY</p>
                <h2 className="mt-1 text-[2.15rem] font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
                  Win up to <span className="text-brand">$100</span>
                </h2>
                <p className="mt-3 max-w-md text-sm text-white/70">Three Christmas spins per UTC day. Credits go to USDT.</p>
                <button
                  type="button"
                  onClick={() => (user ? openSpin() : openAuth('login'))}
                  className="bz-play mt-6 inline-flex items-center rounded-xl px-7 py-3 text-sm"
                >
                  Spin now
                </button>
              </div>
            ),
          },
          {
            key: 'xmas-gift',
            image: '/img/xmas-hero-gift.jpg',
            overlay: (
              <div className="max-w-xl [text-shadow:0_2px_24px_rgba(0,0,0,0.55)]">
                <Badge>One-time gift</Badge>
                <p className="mt-4 text-lg font-bold tracking-wide text-white sm:text-2xl">REDEEM {XMAS_CODE}</p>
                <h2 className="mt-1 text-[2.15rem] font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-[3.5rem]">
                  Get <span className="text-brand">${XMAS_GIFT_USDT}</span>
                  <br />
                  USDT
                </h2>
                <p className="mt-3 max-w-md text-sm text-white/70">Once per account on the Bonus page.</p>
                <Link href="/bonus" className="bz-play mt-6 inline-flex items-center rounded-xl px-7 py-3 text-sm">
                  Redeem gift
                </Link>
              </div>
            ),
          },
        ]
      : []),
  ]

  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const count = slides.length

  useEffect(() => {
    setIndex(0)
  }, [count])

  useEffect(() => {
    if (count < 2 || paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), INTERVAL_MS)
    return () => window.clearInterval(id)
  }, [count, paused])

  const go = (next: number) => setIndex((next + count) % count)

  return (
    <section
      className="relative mt-4 overflow-hidden rounded-2xl border border-white/10"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Home promotions"
    >
      <div className="relative min-h-[220px] sm:min-h-[300px] lg:min-h-[340px]">
        {slides.map((slide, i) => (
          <div
            key={slide.key}
            className={cn(
              'absolute inset-0 transition-opacity duration-700',
              i === index ? 'z-[1] opacity-100' : 'pointer-events-none z-0 opacity-0',
            )}
            aria-hidden={i !== index}
          >
            <img
              src={slide.image}
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-[center_right]"
            />
            <div className="relative flex h-full min-h-[220px] flex-col justify-center px-5 py-8 sm:min-h-[300px] sm:px-14 lg:min-h-[340px] lg:px-16">
              {slide.overlay}
            </div>
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => go(index - 1)}
            className="absolute left-2 top-1/2 z-[2] hidden size-9 -translate-y-1/2 place-items-center rounded-full text-white/80 hover:text-white sm:grid"
          >
            <ChevronLeft className="size-8" strokeWidth={1.75} />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => go(index + 1)}
            className="absolute right-2 top-1/2 z-[2] hidden size-9 -translate-y-1/2 place-items-center rounded-full text-white/80 hover:text-white sm:grid"
          >
            <ChevronRight className="size-8" strokeWidth={1.75} />
          </button>
          <div className="absolute bottom-4 left-0 right-0 z-[2] flex justify-center gap-1.5">
            {slides.map((slide, i) => (
              <button
                key={slide.key}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === index}
                onClick={() => go(i)}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  i === index ? 'w-5 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70',
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
