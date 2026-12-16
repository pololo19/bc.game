'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { GAMES } from '@/lib/games'

const BANNERS = [
  '/img/banners/PenaltyShootOut_PragmaticPlay.png',
  '/img/banners/GoldenChicken_SpadeGaming.png',
  '/img/banners/RocketBlastMegaways _PragmaticPlay.png',
  '/img/banners/GateofOlympus_PragmaticPlay.png',
  '/img/banners/SugarSupreme_PragmaticPlay.png',
  '/img/banners/BigBassCrash_PragmaticPlay.png',
  '/img/banners/Spaceman_PragmaticPlay.png',
  '/img/banners/BuffaloKing_PragmaticPlay.png',
  '/img/banners/Baccarat_PragmaticLive.png',
  '/img/banners/BigBass_PragmaticPlay.png',
  '/img/banners/FuryofOdin_PragmaticPlay.png',
  '/img/banners/GrayhoundRacing_GoldenRace.png',
  '/img/banners/Keno_TvBet.png',
]

export function BannerSlider({ className }: { className?: string }) {
  const scroller = useRef<HTMLDivElement>(null)
  const paused = useRef(false)
  const [hover, setHover] = useState(false)
  paused.current = hover

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => {
      if (paused.current) return
      const card = el.querySelector('a')
      const step = card ? card.getBoundingClientRect().width + 10 : 240
      const max = el.scrollWidth - el.clientWidth
      if (el.scrollLeft >= max - 8) el.scrollTo({ left: 0, behavior: 'smooth' })
      else el.scrollBy({ left: step, behavior: 'smooth' })
    }, 5000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <div
      ref={scroller}
      className={`no-scrollbar flex snap-x gap-2.5 overflow-x-auto ${className ?? ''}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      {BANNERS.map((src, index) => {
        const game = GAMES[index % GAMES.length]
        return (
          <Link
            key={src}
            href={`/game/${game.slug}`}
            className="w-[46%] shrink-0 snap-start sm:w-[32%] min-[870px]:w-[24%] min-[1400px]:w-[19%]"
          >
            <img
              src={src.replace(/ /g, '%20')}
              alt=""
              className="aspect-[443/196] w-full rounded-2xl object-cover ring-1 ring-white/10 transition duration-300 hover:ring-brand/40"
            />
          </Link>
        )
      })}
    </div>
  )
}
