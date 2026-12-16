'use client'

import type { CSSProperties, ReactElement, ReactNode } from 'react'
import type { GameSlug } from './GameArt'

/**
 * Clean monochrome game marks for the sidebar (BC.Game style), inheriting
 * `currentColor` so they stay muted at rest and brighten on hover/active.
 */
function Mark({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      style={style}
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

/** Shooting comet / meteor */
function CrashIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <path d="M16.9 4.2a4.6 4.6 0 0 1 2.9 7.8l-7.2 6.8a1 1 0 0 1-1.3-1.5l3.1-3.4-5.7 3.8a1 1 0 0 1-1.2-1.6l3.9-3.6-6 3a1 1 0 0 1-1.1-1.6l8.9-8.1a4.6 4.6 0 0 1 3.7-1.6Zm-.7 2.8a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />
    </Mark>
  )
}

/** Circular wheel with top pointer */
function WheelIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <path d="M12 2.5a3.2 3.2 0 0 1 3.2 3.2c0 1.8-3.2 5.3-3.2 5.3S8.8 7.5 8.8 5.7A3.2 3.2 0 0 1 12 2.5Zm0 2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4Z" />
      <path d="M16.2 7.5a7.5 7.5 0 1 1-8.4 0l1.1 1.7a5.5 5.5 0 1 0 6.2 0l1.1-1.7Z" />
      <circle cx="12" cy="14" r="2.2" />
    </Mark>
  )
}

/** Classic round bomb with sparkling fuse */
function MinesIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <circle cx="10.5" cy="14" r="7" />
      <rect x="13.4" y="6.2" width="3.6" height="2.6" rx=".8" transform="rotate(35 15.2 7.5)" />
      <path d="M16.5 6.2c.9-.9 2-1.2 3.1-.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <circle cx="20.4" cy="4.8" r="1.2" />
      <circle cx="18.2" cy="3" r=".9" />
      <circle cx="21" cy="7.6" r=".8" />
    </Mark>
  )
}

/** Minimalist circular badge with bold "A" / die mark */
function DiceIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9Zm1.1 4.8h-2.2L7.7 16h2.1l.6-1.7h3.2l.6 1.7h2.1l-3.2-8.2Zm-2.1 4.8 1-2.8 1 2.8h-2Z"
      />
    </Mark>
  )
}

/** Plinko dropping ball with spark dots */
function PlinkoIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <circle cx="10.8" cy="13.8" r="6.8" />
      <circle cx="18.2" cy="5.8" r="1.5" />
      <circle cx="15.2" cy="4.2" r="1" />
      <circle cx="20" cy="9.2" r="1.1" />
    </Mark>
  )
}

/** Limbo bell / upward thrust silhouette */
function LimboIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <path d="M12 3a1.6 1.6 0 0 1 1.6 1.6v.5a6.2 6.2 0 0 1 4.6 6v4.1l1.5 1.7a.8.8 0 0 1-.6 1.3H4.9a.8.8 0 0 1-.6-1.3l1.5-1.7v-4.1a6.2 6.2 0 0 1 4.6-6v-.5A1.6 1.6 0 0 1 12 3Z" />
      <path d="M9.7 19.2a2.4 2.4 0 0 0 4.6 0H9.7Z" />
    </Mark>
  )
}

/** Tilted double-coin silhouette */
function CoinflipIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <ellipse cx="10.2" cy="12" rx="5.2" ry="7.4" transform="rotate(-12 10.2 12)" />
      <path
        d="M14.8 5.2c2.8.8 4.6 3.7 4.4 7.1-.2 3.3-2.3 5.9-5.1 6.5 1.8-1.4 2.8-3.8 2.8-6.6 0-2.9-.8-5.4-2.1-7Z"
        opacity="0.75"
      />
    </Mark>
  )
}

/** Stacked cards + chip — sidebar Casino mark (same monochrome language as originals). */
export function CasinoIcon(props: { className?: string; style?: CSSProperties }) {
  return (
    <Mark {...props}>
      <path
        d="M9.2 4.2h7.2a2.2 2.2 0 0 1 2.2 2.2v9.4a2.2 2.2 0 0 1-2.2 2.2H9.2a2.2 2.2 0 0 1-2.2-2.2V6.4a2.2 2.2 0 0 1 2.2-2.2Z"
        opacity="0.55"
        transform="rotate(12 12.8 11)"
      />
      <path d="M6.4 5.4h7.4a2.1 2.1 0 0 1 2.1 2.1v10a2.1 2.1 0 0 1-2.1 2.1H6.4a2.1 2.1 0 0 1-2.1-2.1v-10a2.1 2.1 0 0 1 2.1-2.1Z" />
      <circle cx="10.1" cy="12.4" r="2.35" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="10.1" cy="12.4" r="0.85" />
      <path d="M7.8 7.6h1.4M7.8 17.2h1.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" fill="none" />
    </Mark>
  )
}

const ICONS: Record<GameSlug, (props: { className?: string; style?: CSSProperties }) => ReactElement> = {
  dice: DiceIcon,
  limbo: LimboIcon,
  mines: MinesIcon,
  plinko: PlinkoIcon,
  wheel: WheelIcon,
  crash: CrashIcon,
  coinflip: CoinflipIcon,
}

export function GameIcon({
  slug,
  className,
  style,
}: {
  slug: GameSlug
  className?: string
  style?: CSSProperties
}): ReactElement {
  const Icon = ICONS[slug] ?? DiceIcon
  return <Icon className={className} style={style} />
}
