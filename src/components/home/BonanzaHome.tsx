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

        <button type="button" onClick={deposit} className="deposit-ocean-banner group relative block w-full overflow-hidden rounded-2xl text-left ring-1 ring-white/10">
          <img src="/img/deposit-banner-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
          <span className="deposit-ocean-bubbles" aria-hidden />
          <span className="relative z-[1] flex min-h-[148px] items-center sm:min-h-[210px] lg:min-h-[228px]">
            <span className="flex w-[56%] flex-col justify-center gap-3 py-4 pl-4 pr-2 sm:w-[52%] sm:gap-8 sm:py-7 sm:pl-8">
              <span className="text-[14px] font-bold leading-snug min-[390px]:text-base sm:text-3xl lg:text-[32px] lg:leading-tight">
                <span className="text-[#FF9E4F]">Fast & Easy Way</span>
                <span className="text-white"> to get started 300% </span>
                <span className="text-brand">deposit bonus!</span>
              </span>
              <span className="bz-play flex h-9 w-[min(100%,160px)] items-center justify-center rounded-full text-xs font-bold sm:h-12 sm:w-[180px] sm:text-base">
                Deposit
              </span>
            </span>
            <img
              src="/img/deposit-banner-shark.png"
              alt=""
              className="pointer-events-none absolute bottom-[-6%] right-[-4%] h-[118%] w-auto max-w-[54%] object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)] sm:right-[1%] sm:max-w-[46%]"
            />
          </span>
        </button>

        <LiveBets appearance="race" limit={10} />

        <Link href="/vip" className="vip-enchant-banner group relative block w-full overflow-hidden rounded-2xl text-left ring-1 ring-white/10">
          <img src="/img/vip-banner-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
          <span className="vip-enchant-sparkles" aria-hidden />
          <span className="relative z-[1] flex min-h-[148px] items-center sm:min-h-[210px] lg:min-h-[228px]">
            <span className="flex w-[58%] flex-col justify-center gap-1.5 py-4 pl-4 pr-2 sm:w-[48%] sm:gap-3 sm:py-7 sm:pl-8">
              <span className="text-[13px] font-bold leading-snug min-[390px]:text-base sm:text-3xl lg:text-[32px] lg:leading-tight">
                <span className="text-white">Unlock exclusive </span>
                <span className="bg-gradient-to-b from-[#FFE58A] to-[#E0B84A] bg-clip-text text-transparent">VIP</span>
                <span className="text-white"> rewards</span>
              </span>
              <img src="/img/logo.png" alt="Bonenza" className="h-7 w-auto object-contain object-left sm:h-10 lg:h-12" />
              <span className="text-[10px] font-semibold text-[#E8C36A] sm:text-sm">*Only in the VIP club</span>
            </span>
            <img
              src="/img/vip-banner-sorceress.png"
              alt=""
              className="pointer-events-none absolute bottom-[-8%] right-[-6%] h-[128%] w-auto max-w-[58%] object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)] sm:right-[-1%] sm:max-w-[52%] lg:max-w-[48%]"
            />
          </span>
        </Link>

        <Link href="/referral" className="referral-stage-banner group relative block w-full overflow-hidden rounded-2xl text-left ring-1 ring-white/10">
          <img src="/img/referral-banner-bg.jpg" alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
          <span className="referral-stage-stars" aria-hidden />
          <span className="relative z-[1] flex min-h-[148px] items-center sm:min-h-[210px] lg:min-h-[228px]">
            <span className="sr-only">Refer a friend and get $1,000 + 15% commission</span>
            <img
              src="/img/referral-banner-characters.png"
              alt=""
              className="pointer-events-none absolute bottom-[-10%] right-[-8%] h-[128%] w-auto max-w-[72%] object-contain drop-shadow-[0_18px_28px_rgba(0,0,0,0.45)] sm:right-[2%] sm:max-w-[56%] lg:max-w-[50%]"
            />
          </span>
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
