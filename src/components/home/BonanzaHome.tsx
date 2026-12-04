'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { GAMES } from '@/lib/games'
import type { GameSlug } from '@/components/art/GameArt'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'
import { LiveBets } from '@/components/shared/LiveBets'
import { BannerSlider } from './BannerSlider'
import { BonanzaGameCard } from './BonanzaGameCard'
import Script from 'next/script'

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
    <div className="mx-auto w-full max-w-[1430px] px-3 pb-6 sm:px-10">
      <section className="relative mt-4 min-h-[170px] overflow-hidden rounded-xl sm:min-h-[320px] lg:min-h-[384px]">
        <img
          src="/img/homepage-bg-15.png"
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center sm:object-right"
        />
        <div className="relative z-[1] flex min-h-[170px] flex-col justify-center px-4 py-6 sm:min-h-[320px] sm:px-8 lg:min-h-[384px]">
          {user ? (
            <div className="max-w-xl">
              <p className="text-sm font-semibold text-white sm:text-2xl">Welcome back, {user.username}</p>
              <p className="mt-2 text-base font-bold text-white sm:text-2xl">FIRST DEPOSIT BONUS</p>
              <p className="bz-text text-2xl font-bold sm:text-5xl">+180% REWARDS</p>
              <div className="mt-3 max-w-xs">
                <div className="mb-1 flex justify-between text-xs text-[#98A7B5]">
                  <span>{user.vip.tier.name}</span>
                  <span>{Math.round(user.vip.progress * 100)}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#283548]">
                  <div className="h-full bg-[#00BAE6]" style={{ width: `${Math.round(user.vip.progress * 100)}%` }} />
                </div>
              </div>
              <button
                type="button"
                onClick={() => openDeposit()}
                className="bz-play mt-4 inline-flex rounded-xl px-6 py-3 text-sm font-semibold text-white hover:opacity-90"
              >
                Deposit & Play
              </button>
            </div>
          ) : (
            <div className="max-w-xl">
              <p className="text-sm font-bold sm:text-xl">
                <span className="text-white">SIGN UP & </span>
                <span className="text-[#38BDF8]">GET REWARD</span>
              </p>
              <p className="text-2xl font-semibold tracking-tight sm:text-5xl lg:text-6xl">
                <span className="font-bold text-white">UP TO </span>
                <span className="bz-text font-bold">$20,000.00</span>
              </p>
              <div className="mt-3 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="bz-signup rounded-xl px-5 py-2.5 text-xs font-medium text-white hover:opacity-90 sm:px-6 sm:py-3.5 sm:text-base"
                >
                  Sign up now
                </button>
                <span className="text-xs text-white sm:text-base">or</span>
                <button
                  type="button"
                  onClick={() => openAuth('login')}
                  className="rounded-xl px-4 py-2.5 text-xs font-medium text-white hover:bg-white/10 sm:text-base"
                >
                  Sign in
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="mt-8 flex flex-col gap-8 sm:mt-10 sm:gap-12">
        <BannerSlider />

        <GameRow title="Top Rated Games" href="/casino" games={rated} />

        <button type="button" onClick={deposit} className="relative block w-full text-left">
          <img src="/img/octopus.png" alt="" className="hidden w-full rounded-xl object-cover lg:block" />
          <img src="/img/mobile-octopus.png" alt="" className="w-full rounded-xl object-cover lg:hidden" />
          <span className="absolute inset-y-[10%] left-[8%] flex w-[55%] flex-col justify-between">
            <span className="text-sm font-semibold min-[390px]:text-lg sm:text-3xl lg:text-3xl">
              <span className="text-[#FF9E4F]">Fast & Easy Way</span>
              <span className="text-white"> to get started 300% </span>
              <span className="text-[#38BDF8]">deposit bonus!</span>
            </span>
            <span className="bz-play flex h-9 w-[80%] max-w-[250px] items-center justify-center rounded-xl text-xs font-semibold text-white sm:h-12 sm:text-base">
              Deposit
            </span>
          </span>
        </button>

        <LiveBets appearance="race" limit={10} />

        <Link href="/vip" className="hidden w-full sm:block">
          <img src="/img/whale.png" alt="" className="hidden w-full rounded-xl object-cover md:block" />
          <img src="/img/mobile-whale.png" alt="" className="w-full rounded-xl object-cover md:hidden" />
        </Link>

        <Link href="/referral" className="block w-full overflow-hidden rounded-xl">
          <img
            src="/img/page/banner-affiliate.png"
            alt="Refer a friend and get $1,000 + 15% commission"
            className="hidden w-full object-cover sm:block"
          />
          <img
            src="/img/page/banner-affiliate-mobile.png"
            alt="Refer a friend and get $1,000 + 15% commission"
            className="w-full object-cover sm:hidden"
          />
        </Link>

        <GameRow title="Recommended Games" href="/casino" games={recommended} />

        <section className="grid gap-10 py-5 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 className="text-sm font-semibold text-white">Crypto Online Casino</h2>
            <p className="mt-5 text-justify text-sm text-[#939699]">
              Casinos online have not always been around, but we can safely say that online casinos have been used a lot since they came on the market. And it&apos;s not in short demand nor options, and now in 2023, we have 1000s and 1000s to pick from — it&apos;s just a matter of what you like and what payment options you would like to see at the casino.
            </p>
            {more && (
              <p className="mt-5 text-justify text-sm text-[#939699]">
                Players are always looking for something new, which will help make the gaming experience so much better and more accessible. Allowing the player to focus on the absolute fun of a casino, that&apos;s right, the games themselves.
              </p>
            )}
            <button type="button" onClick={() => setMore((v) => !v)} className="mt-5 flex items-center gap-2 text-sm text-[#38BDF8]">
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
              className="h-[100px] w-full resize-none rounded-[3px] bg-[#0C2442] p-5 text-sm text-[#939699] outline-none placeholder:text-[#98A7B5]"
            />
            <div className="mt-5 flex flex-col-reverse items-center gap-5 lg:flex-row">
              <button type="submit" className="bz-play flex h-10 w-full items-center justify-center rounded-[5px] text-sm font-semibold text-white hover:opacity-90 lg:w-[162px]">
                Leave a message
              </button>
              <p className="text-sm text-[#939699]">Now get rewarded for your valuable feedback.</p>
            </div>
            {sent && <p className="mt-3 text-sm text-[#3BC117]">Thanks — we got your message.</p>}
            <p className="mt-5 text-center text-sm text-[#939699] lg:text-left">
              Or Email us at <a className="text-[#38BDF8]" href="mailto:feedback@bonenza.com">feedback@bonenza.com</a>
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
  href: string
  games: ReadonlyArray<{ slug: GameSlug; name: string; tagline: string }>
}) {
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-semibold text-white sm:text-xl">{title}</h2>
        <Link href={href} className="rounded-[5px] px-2.5 py-2 text-xs font-bold text-[#38BDF8] hover:bg-[#6b7180] hover:text-white">
          View all
        </Link>
      </div>
      <div className="no-scrollbar -my-3 flex gap-3 overflow-x-auto py-3">
        {games.map((game) => (
          <div key={title + game.slug} className="w-[42%] shrink-0 sm:w-[180px] lg:w-[200px]">
            <BonanzaGameCard slug={game.slug} name={game.name} tagline={game.tagline} />
          </div>
        ))}
      </div>
    </section>
  )
}
