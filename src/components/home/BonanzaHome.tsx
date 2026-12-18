'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { GAMES } from '@/lib/games'
import type { GameSlug } from '@/components/art/GameArt'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { LiveBets } from '@/components/shared/LiveBets'
import { BonanzaGameCard } from './BonanzaGameCard'
import { XmasHomeStrip } from '@/components/shared/XmasPromo'
import { HeroSlider } from './HeroSlider'

export function BonanzaHome() {
  const user = useSession((s) => s.user)
  const openAuth = useSession((s) => s.openAuth)
  const openDeposit = useSession((s) => s.openDeposit)
  const [feedback, setFeedback] = useState('')
  const [sent, setSent] = useState(false)
  const [more, setMore] = useState(false)
  const rated = [...GAMES]
  const recommended = [...GAMES].reverse()

  function deposit() {
    if (user) openDeposit()
    else openAuth('login')
  }

  return (
    <div className="relative mx-auto w-full max-w-[1430px] px-3 pb-6 sm:px-10">
      <XmasHomeStrip />
      <HeroSlider />

      <div className="relative z-[1] mt-8 flex flex-col gap-8 sm:mt-10 sm:gap-12">
        <GameRow title="Bonenza Originals" href="/casino" games={rated} />

        <button type="button" onClick={deposit} className="group relative block w-full overflow-hidden rounded-2xl text-left ring-1 ring-white/10">
          <img src="/img/octopus.png" alt="" className="hidden w-full object-cover transition duration-500 group-hover:scale-[1.02] lg:block" />
          <img src="/img/mobile-octopus.png" alt="" className="w-full object-cover transition duration-500 group-hover:scale-[1.02] lg:hidden" />
          <span className="absolute inset-0 bg-gradient-to-r from-black/35 to-transparent" aria-hidden />
          <span className="absolute inset-y-[10%] left-[8%] flex w-[55%] flex-col justify-between">
            <span className="text-sm font-semibold min-[390px]:text-lg sm:text-3xl lg:text-3xl">
              <span className="text-[#FF9E4F]">Fast & Easy Way</span>
              <span className="text-white"> to get started 300% </span>
              <span className="text-brand">deposit bonus!</span>
            </span>
            <span className="bz-play flex h-9 w-[80%] max-w-[250px] items-center justify-center rounded-xl text-xs sm:h-12 sm:text-base">
              Deposit
            </span>
          </span>
        </button>

        <LiveBets appearance="race" limit={10} />

        <Link href="/vip" className="group hidden w-full overflow-hidden rounded-2xl ring-1 ring-white/10 sm:block">
          <img src="/img/whale.png" alt="" className="hidden w-full object-cover transition duration-500 group-hover:scale-[1.015] md:block" />
          <img src="/img/mobile-whale.png" alt="" className="w-full object-cover transition duration-500 group-hover:scale-[1.015] md:hidden" />
        </Link>

        <Link href="/referral" className="group block w-full overflow-hidden rounded-2xl ring-1 ring-white/10">
          <img
            src="/img/page/banner-affiliate.png"
            alt="Refer a friend and get $1,000 + 15% commission"
            className="hidden w-full object-cover transition duration-500 group-hover:scale-[1.015] sm:block"
          />
          <img
            src="/img/page/banner-affiliate-mobile.png"
            alt="Refer a friend and get $1,000 + 15% commission"
            className="w-full object-cover transition duration-500 group-hover:scale-[1.015] sm:hidden"
          />
        </Link>

        <GameRow title="Recommended Games" href="/casino" games={recommended} />

        <section className="grid gap-10 rounded-2xl border border-white/8 bg-panel/60 p-5 backdrop-blur-sm sm:p-8 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="section-title text-sm sm:text-base">Crypto Online Casino</h2>
            <p className="mt-5 text-justify text-sm text-muted">
              Casinos online have not always been around, but we can safely say that online casinos have been used a lot since they came on the market. And it&apos;s not in short demand nor options, and now in 2023, we have 1000s and 1000s to pick from — it&apos;s just a matter of what you like and what payment options you would like to see at the casino.
            </p>
            {more && (
              <p className="mt-5 text-justify text-sm text-muted">
                Players are always looking for something new, which will help make the gaming experience so much better and more accessible. Allowing the player to focus on the absolute fun of a casino, that&apos;s right, the games themselves.
              </p>
            )}
            <button type="button" onClick={() => setMore((v) => !v)} className="mt-5 flex items-center gap-2 text-sm font-semibold text-brand hover:brightness-110">
              {more ? 'Show Less' : 'Show More'}
              <ArrowRight className="size-4" />
            </button>
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              if (!feedback.trim()) {
                toast.error('Please leave a message')
                return
              }
              setFeedback('')
              setSent(true)
            }}
          >
            <h2 className="mb-5 text-center text-sm font-semibold text-white lg:text-left">Help us improve your experience</h2>
            <textarea
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              placeholder="Found a bug? Or have any recommendations? Please leave your message here and our team will work on it!"
              className="h-[100px] w-full resize-none rounded-xl border border-white/10 bg-elevated/80 p-5 text-sm text-muted outline-none placeholder:text-faint focus:border-brand/40"
            />
            <div className="mt-5 flex flex-col-reverse items-center gap-5 lg:flex-row">
              <button type="submit" className="bz-play flex h-10 w-full items-center justify-center rounded-xl text-sm lg:w-[162px]">
                Leave a message
              </button>
              <p className="text-sm text-muted">Now get rewarded for your valuable feedback.</p>
            </div>
            {sent && <p className="mt-3 text-sm text-brand">Thanks — we got your message.</p>}
            <p className="mt-5 text-center text-sm text-muted lg:text-left">
              Or Email us at <a className="font-semibold text-brand hover:underline" href="mailto:feedback@bonenza.com">feedback@bonenza.com</a>
            </p>
          </form>
        </section>
      </div>
    </div>
  )
}

function GameRow({
  title,
  href,
  games,
}: {
  title: string
  href?: string
  games: ReadonlyArray<{ slug: GameSlug; name: string; tagline: string }>
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const drag = useRef({ active: false, moved: false, startX: 0, scrollLeft: 0 })

  function onMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    const el = trackRef.current
    if (!el) return
    drag.current = {
      active: true,
      moved: false,
      startX: e.pageX - el.offsetLeft,
      scrollLeft: el.scrollLeft,
    }
  }

  function onMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    if (!drag.current.active) return
    const el = trackRef.current
    if (!el) return
    const x = e.pageX - el.offsetLeft
    const walk = x - drag.current.startX
    if (Math.abs(walk) > 5) drag.current.moved = true
    el.scrollLeft = drag.current.scrollLeft - walk
  }

  function endDrag() {
    drag.current.active = false
  }

  function onClickCapture(e: React.MouseEvent<HTMLDivElement>) {
    if (drag.current.moved) {
      e.preventDefault()
      e.stopPropagation()
      drag.current.moved = false
    }
  }

  return (
    <section>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="section-title text-base sm:text-xl">
          <span className="live-dot" aria-hidden />
          {title}
        </h2>
        {href && (
          <Link href={href} className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand sm:text-sm">
            All
            <ArrowRight className="size-3.5" />
          </Link>
        )}
      </div>
      <div
        ref={trackRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className="no-scrollbar -my-3 flex cursor-grab select-none gap-3 overflow-x-auto py-3 active:cursor-grabbing"
      >
        {games.map((game) => (
          <div key={title + game.slug} className="w-[42%] shrink-0 sm:w-[180px] lg:w-[200px]">
            <BonanzaGameCard slug={game.slug} name={game.name} tagline={game.tagline} />
          </div>
        ))}
      </div>
    </section>
  )
}
