'use client'

import { useId } from 'react'
import { cn } from '@/lib/utils'

const TILES = Array.from({ length: 25 }, (_, i) => i)

interface Props {
  revealed: number[]
  mines: number[]
  /** When true, unrevealed mines/gems are shown after bust/cashout. */
  expose: boolean
  active: boolean
  busy: boolean
  pending: number | null
  onReveal: (tile: number) => void
}

export function MinesBoard({
  revealed,
  mines,
  expose,
  active,
  busy,
  pending,
  onReveal,
}: Props) {
  return (
    <div className="relative w-full max-w-[440px]">
      <div
        className="pointer-events-none absolute inset-[-8%] rounded-[32px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(56,100,160,0.28) 0%, transparent 70%)',
        }}
        aria-hidden
      />
      <div className="relative grid grid-cols-5 gap-2 sm:gap-2.5">
        {TILES.map((tile) => {
          const isRevealed = revealed.includes(tile)
          const isMine = mines.includes(tile)
          const showMine = isMine && (isRevealed || expose)
          const showSafe = isRevealed && !isMine
          const showHiddenGem = expose && !isMine && !isRevealed
          const opened = showMine || showSafe || showHiddenGem

          return (
            <button
              key={tile}
              type="button"
              onClick={() => onReveal(tile)}
              disabled={!active || isRevealed || busy}
              aria-label={`Tile ${tile + 1}`}
              className={cn(
                'relative grid aspect-square place-items-center rounded-[22%] transition-all duration-200',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                // Closed / raised tile
                !opened &&
                  'bg-[#2a3140] shadow-[inset_1px_1px_0_rgba(255,255,255,0.08),inset_-1px_-1px_0_rgba(0,0,0,0.35),0_6px_10px_rgba(0,0,0,0.35)]',
                // Open / recessed well
                opened &&
                  'bg-[#141a24] shadow-[inset_0_4px_10px_rgba(0,0,0,0.65),inset_0_0_0_1px_rgba(255,255,255,0.04)]',
                showMine && 'bg-[#2a1520] shadow-[inset_0_4px_12px_rgba(0,0,0,0.7),0_0_0_1px_rgba(248,113,113,0.35)]',
                (showSafe || showHiddenGem) &&
                  'bg-[#12202e] shadow-[inset_0_4px_12px_rgba(0,0,0,0.65),0_0_0_1px_rgba(52,232,122,0.28)]',
                showHiddenGem && 'opacity-75',
                !active && !expose && 'cursor-not-allowed opacity-55',
                pending === tile && 'animate-pulse',
                active &&
                  !isRevealed &&
                  !busy &&
                  'hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 active:scale-[0.97]',
              )}
            >
              {showMine && <MineBomb className="size-[58%] drop-shadow-[0_4px_8px_rgba(0,0,0,0.45)]" />}
              {(showSafe || showHiddenGem) && (
                <MineGem
                  className={cn(
                    'size-[54%]',
                    showSafe && 'animate-pop drop-shadow-[0_0_14px_rgba(52,232,122,0.55)]',
                  )}
                />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Faceted green emerald — pure SVG, no raster / canvas assets. */
function MineGem({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, '')
  const glow = `mgGlow-${uid}`
  const body = `mgBody-${uid}`
  const facet = `mgFacet-${uid}`
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <radialGradient id={glow} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#6eff9a" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#16c45a" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#16c45a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={body} x1="18%" y1="8%" x2="82%" y2="92%">
          <stop offset="0%" stopColor="#c8ffe0" />
          <stop offset="40%" stopColor="#34e87a" />
          <stop offset="100%" stopColor="#0a9a45" />
        </linearGradient>
        <linearGradient id={facet} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill={`url(#${glow})`} />
      <path
        d="M32 6 L54 22 L46 52 L18 52 L10 22 Z"
        fill={`url(#${body})`}
        stroke="#9effc0"
        strokeWidth="1.2"
      />
      <path d="M32 6 L32 52 L18 52 L10 22 Z" fill="#0f7a38" opacity="0.35" />
      <path d="M32 6 L54 22 L46 52 L32 52 Z" fill="#5dff9a" opacity="0.28" />
      <path d="M10 22 L54 22 L32 34 Z" fill={`url(#${facet})`} />
      <path d="M22 16 L30 20 L26 28 Z" fill="#ffffff" opacity="0.5" />
    </svg>
  )
}

/** Glossy cartoon bomb with lit fuse — pure SVG. */
function MineBomb({ className }: { className?: string }) {
  const uid = useId().replace(/:/g, '')
  const body = `mbBody-${uid}`
  const shine = `mbShine-${uid}`
  const spark = `mbSpark-${uid}`
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <radialGradient id={body} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#4a5568" />
          <stop offset="45%" stopColor="#1a1f2a" />
          <stop offset="100%" stopColor="#05070c" />
        </radialGradient>
        <radialGradient id={shine} cx="32%" cy="28%" r="40%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={spark} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#fde047" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="56" rx="16" ry="4" fill="#000" opacity="0.35" />
      <path
        d="M38 18 C42 12, 48 10, 52 8"
        fill="none"
        stroke="#c4a574"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="53" cy="7" r="4.5" fill={`url(#${spark})`}>
        <animate attributeName="r" values="3.5;5;3.5" dur="0.6s" repeatCount="indefinite" />
      </circle>
      <circle cx="53" cy="7" r="2" fill="#fff7ed" />
      <rect
        x="28"
        y="16"
        width="12"
        height="6"
        rx="1.5"
        fill="#2d3748"
        stroke="#94a3b8"
        strokeWidth="0.8"
      />
      <circle cx="32" cy="36" r="18" fill={`url(#${body})`} />
      <circle cx="32" cy="36" r="18" fill={`url(#${shine})`} />
      <path
        d="M22 30 C24 26, 28 24, 31 25"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  )
}
