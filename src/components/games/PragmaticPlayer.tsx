'use client'

import { useEffect, useRef, useState } from 'react'
import { Maximize2, RefreshCw } from 'lucide-react'
import { pragmaticDemoUrl, type PragmaticGame } from '@/lib/pragmatic'
import { useSession } from '@/store/session'

export function PragmaticPlayer({ game }: { game: PragmaticGame }) {
  const { user, currency, setBalance } = useSession()
  const wrapRef = useRef<HTMLDivElement>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [launchUrl, setLaunchUrl] = useState(() => pragmaticDemoUrl(game.symbol))

  // Request a real-money Seamless Wallet launch URL when configured; falls back to demo.
  useEffect(() => {
    let cancelled = false
    async function resolveLaunch() {
      try {
        const res = await fetch('/api/pragmatic/launch', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ slug: game.slug, currency }),
        })
        if (!res.ok) return
        const data = (await res.json()) as { url?: string }
        if (!cancelled && data.url) setLaunchUrl(data.url)
      } catch {
        /* keep default demo URL */
      }
    }
    void resolveLaunch()
    return () => {
      cancelled = true
    }
  }, [game.slug, currency, user?.id, reloadKey])

  // Real-time balance sync while playing Pragmatic Play games.
  useEffect(() => {
    if (!user) return
    let active = true

    async function syncBalance() {
      try {
        const res = await fetch('/api/wallet', { cache: 'no-store' })
        if (!res.ok || !active) return
        const data = (await res.json()) as { balances?: Record<string, string> }
        if (data.balances) {
          for (const [code, amount] of Object.entries(data.balances)) {
            setBalance(code, amount)
          }
        }
      } catch {
        /* ignore transient network errors */
      }
    }

    const id = setInterval(() => void syncBalance(), 2000)
    return () => {
      active = false
      clearInterval(id)
    }
  }, [user, setBalance])

  function toggleFullscreen() {
    const el = wrapRef.current
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else {
      void el.requestFullscreen()
    }
  }

  return (
    <div
      ref={wrapRef}
      className="overflow-hidden rounded-2xl border border-white/10 bg-[#081629] shadow-[0_14px_40px_rgba(0,0,0,0.4)]"
    >
      <div className="relative aspect-[16/10] w-full min-h-[420px] bg-black sm:min-h-[540px]">
        <iframe
          key={`${launchUrl}-${reloadKey}`}
          src={launchUrl}
          title={game.name}
          allow="fullscreen; autoplay; encrypted-media"
          allowFullScreen
          className="h-full w-full border-0"
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0C2442] px-4 py-3 text-xs text-[#98A7B5]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-bold text-white">{game.name}</span>
          <span>Pragmatic Play</span>
          <span className="tabular rounded-md bg-white/5 px-2 py-0.5 text-[#0dfde4]">
            RTP {game.rtp}
          </span>
          <span className="tabular rounded-md bg-white/5 px-2 py-0.5 text-[#FBBF24]">
            Max Win {game.maxWin}
          </span>
          <span className="hidden sm:inline">Volatility: {game.volatility}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#081629] px-3 py-1.5 font-semibold text-[#98A7B5] transition-colors hover:border-[#00bae6]/50 hover:text-white"
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Reload
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#081629] px-3 py-1.5 font-semibold text-[#98A7B5] transition-colors hover:border-[#00bae6]/50 hover:text-white"
          >
            <Maximize2 className="size-3.5" aria-hidden />
            Fullscreen
          </button>
        </div>
      </div>
    </div>
  )
}
