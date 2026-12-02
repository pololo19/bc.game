'use client'

import Link from 'next/link'
import { useEffect, useState, type ReactElement } from 'react'
import { ArrowRight } from 'lucide-react'
import { BannerArt, type BannerVariant } from '@/components/art/Banners'
import { cn } from '@/lib/utils'

interface Slide {
  variant: BannerVariant
  eyebrow: string
  title: string
  copy: string
  cta: string
  href: string
  badgeClass: string
  ctaClass: string
}

const SLIDES: readonly Slide[] = [
  {
    variant: 'welcome',
    eyebrow: 'Welcome offer',
    title: '1,000 USDT to start',
    copy: 'Every new account gets a demo bankroll',
    cta: 'Claim bankroll',
    href: '/casino',
    badgeClass: 'border-brand/30 bg-brand/10 text-brand',
    ctaClass: 'bg-brand text-white hover:bg-brand/90',
  },
  {
    variant: 'fairness',
    eyebrow: 'Provably fair',
    title: 'Verify every roll yourself',
    copy: 'Commit-reveal HMAC-SHA256, 1% edge',
    cta: 'See the maths',
    href: '/fairness',
    badgeClass: 'border-info/30 bg-info/10 text-info',
    ctaClass: 'bg-info text-black hover:bg-info/90',
  },
  {
    variant: 'vip',
    eyebrow: 'VIP rakeback',
    title: 'Rakeback on every bet',
    copy: 'Up to 25% of the house edge back',
    cta: 'View VIP tiers',
    href: '/vip',
    badgeClass: 'border-gold/30 bg-gold/10 text-gold',
    ctaClass: 'bg-gold text-black hover:bg-gold/90',
  },
  {
    variant: 'crash',
    eyebrow: 'New game',
    title: 'Multiplayer Crash is live',
    copy: 'Cash out before the bust',
    cta: 'Play Crash',
    href: '/game/crash',
    badgeClass: 'border-danger/30 bg-danger/10 text-danger',
    ctaClass: 'bg-danger text-white hover:bg-danger/90',
  },
]

const ROTATE_MS = 6000

// Left-to-right scrim so the copy stays legible over the artwork.
const SCRIM =
  'bg-[linear-gradient(100deg,rgba(10,12,18,0.97)_0%,rgba(10,12,18,0.9)_32%,rgba(10,12,18,0.5)_60%,rgba(10,12,18,0)_88%)]'

export function HeroCarousel(): ReactElement {
  // Slide 0 is the deterministic initial state: server and client agree on mount.
  const [index, setIndex] = useState(0)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const paused = hovered || focused

  useEffect(() => {
    if (paused) return
    // Read the motion preference here, never during render — matchMedia is
    // client-only and would desync the server-rendered markup.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % SLIDES.length)
    }, ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [paused])

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Promotions"
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      className="panel relative isolate h-[340px] overflow-hidden sm:h-[300px] lg:h-[320px]"
    >
      {SLIDES.map((slide, i) => {
        const active = i === index
        return (
          <div
            key={slide.variant}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${SLIDES.length}: ${slide.title}`}
            aria-hidden={!active}
            className={cn(
              'absolute inset-0 transition-opacity duration-700 ease-out',
              active ? 'opacity-100' : 'pointer-events-none opacity-0',
            )}
          >
            <BannerArt variant={slide.variant} className="absolute inset-0 size-full" />
            <div className={cn('absolute inset-0', SCRIM)} aria-hidden />
            <div className="absolute inset-0 bg-canvas/45 sm:bg-transparent" aria-hidden />
            <div className="relative flex h-full max-w-md flex-col justify-center gap-3 p-5 sm:max-w-lg sm:p-8 lg:p-10">
              <p
                className={cn(
                  'inline-flex w-fit items-center rounded-full border px-3 py-1 text-[11px] font-semibold tracking-wide uppercase',
                  slide.badgeClass,
                )}
              >
                {slide.eyebrow}
              </p>
              <h2 className="text-2xl leading-tight font-black tracking-tight text-ink sm:text-4xl">
                {slide.title}
              </h2>
              <p className="max-w-sm text-sm text-muted sm:text-base">{slide.copy}</p>
              <Link
                href={slide.href}
                tabIndex={active ? undefined : -1}
                className={cn(
                  'mt-1 inline-flex w-fit items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                  slide.ctaClass,
                )}
              >
                {slide.cta}
                <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          </div>
        )
      })}

      <div className="absolute right-4 bottom-4 z-10 flex items-center gap-2 sm:right-6 sm:bottom-6">
        {SLIDES.map((slide, i) => (
          <button
            key={slide.variant}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Show slide ${i + 1} of ${SLIDES.length}: ${slide.title}`}
            aria-current={i === index}
            className={cn(
              'h-2 rounded-full transition-all duration-300',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              i === index ? 'w-6 bg-ink' : 'w-2 bg-ink/30 hover:bg-ink/60',
            )}
          />
        ))}
      </div>
    </section>
  )
}
