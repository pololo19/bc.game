import Link from 'next/link'
import { Crown, Play, Sparkles } from 'lucide-react'
import type { PragmaticGame } from '@/lib/pragmatic'

export function PragmaticCard({ game }: { game: PragmaticGame }) {
  return (
    <Link
      href={`/pragmatic/${game.slug}`}
      title={`${game.name} — Pragmatic Play (${game.rtp} RTP)`}
      className="group relative block aspect-[3/4] w-full overflow-hidden rounded-2xl border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-all duration-300 hover:-translate-y-1.5 hover:border-white/25"
      style={{
        background: `linear-gradient(160deg, ${game.from} 0%, ${game.via} 55%, ${game.to} 100%)`,
      }}
    >
      {/* Ambient radial glow */}
      <div
        className="pointer-events-none absolute -top-8 left-1/2 size-44 -translate-x-1/2 rounded-full opacity-45 blur-3xl transition-opacity duration-300 group-hover:opacity-75"
        style={{ background: game.accent }}
        aria-hidden
      />

      {/* Decorative top badge */}
      {game.badge && (
        <span
          className="absolute left-2.5 top-2.5 z-10 rounded-full px-2 py-0.5 text-[9px] font-black tracking-wider text-[#061121] uppercase shadow"
          style={{ background: game.accent }}
        >
          {game.badge}
        </span>
      )}

      {/* Max win pill */}
      <span className="tabular absolute right-2.5 top-2.5 z-10 rounded-full border border-white/15 bg-black/45 px-2 py-0.5 text-[10px] font-bold text-white/90 backdrop-blur-sm">
        {game.maxWin}
      </span>

      {/* Center emblem */}
      <div className="relative flex h-full flex-col items-center justify-between px-3 pb-4 pt-12 text-center">
        <div
          className="flex size-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.35)] backdrop-blur-sm transition-transform duration-300 group-hover:scale-110"
          style={{ boxShadow: `0 0 28px ${game.accent}44` }}
        >
          <Crown className="size-8" style={{ color: game.accent }} aria-hidden />
        </div>

        <div className="w-full">
          <p className="line-clamp-2 text-base font-black leading-tight tracking-tight text-white uppercase drop-shadow-[0_3px_10px_rgba(0,0,0,0.8)] sm:text-lg">
            {game.name}
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-bold tracking-[0.16em] text-white/75 uppercase">
            <Sparkles className="size-2.5" style={{ color: game.accent }} aria-hidden />
            Pragmatic Play
          </p>
        </div>
      </div>

      {/* Hover border glow + Play */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ boxShadow: `inset 0 0 0 1.5px ${game.accent}aa` }}
        aria-hidden
      />
      <span
        className="absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 scale-90 items-center gap-1.5 rounded-full bg-brand px-3.5 py-2 text-xs font-extrabold text-[#06110a] opacity-0 shadow-[0_10px_28px_rgba(36,238,137,0.45)] transition-all duration-300 group-hover:scale-100 group-hover:opacity-100"
      >
        <Play className="size-3.5 fill-current" aria-hidden />
        Play
      </span>
    </Link>
  )
}
