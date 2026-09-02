import type { CSSProperties, ReactElement, SVGProps } from 'react'
import type { GameSlug } from './GameArt'

/**
 * Compact per-game glyphs for the sidebar and other tight spots.
 *
 * These are deliberately NOT miniatures of `GameArt` — that artwork is a lit,
 * gradient-filled illustration built for a 160px tile and turns to mud below
 * ~32px. These sit next to lucide icons in the nav, so they copy lucide's
 * geometry exactly: 24x24 viewBox, stroke-width 2, round caps and joins, and
 * `currentColor` throughout. That way a game row and a Lobby row read as the
 * same icon set rather than two pasted-together styles.
 */

const BASE: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
}

type IconProps = { className?: string; style?: CSSProperties }

/** Die: rounded square with three pips on the diagonal. */
function DiceIcon({ className, style }: IconProps): ReactElement {
  return (
    <svg {...BASE} className={className} style={style} aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <circle cx="8.5" cy="8.5" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.15" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="15.5" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Limbo: a rocket climbing — the "how high can you go" read. */
function LimboIcon({ className, style }: IconProps): ReactElement {
  return (
    <svg {...BASE} className={className} style={style} aria-hidden="true" focusable="false">
      {/* Body + nose cone */}
      <path d="M12 2.5c2.6 2.2 4 5.2 4 8.4v3.3l-4 2.6-4-2.6v-3.3c0-3.2 1.4-6.2 4-8.4Z" />
      {/* Fins */}
      <path d="M8 11.5 5.5 14v3l2.5-1.6M16 11.5 18.5 14v3L16 15.4" />
      {/* Window + thrust */}
      <circle cx="12" cy="9.5" r="1.4" />
      <path d="M12 19v2.5" />
    </svg>
  )
}

/** Mines: a bomb with a lit fuse. */
function MinesIcon({ className, style }: IconProps): ReactElement {
  return (
    <svg {...BASE} className={className} style={style} aria-hidden="true" focusable="false">
      <circle cx="10.5" cy="14.5" r="6.5" />
      <path d="M15.2 9.8 17.5 7.5" />
      <path d="M17.5 7.5c0-1.6.9-2.5 2.5-2.5" />
      <path d="M20.5 3.2v.1M22.4 5.6v.1" strokeWidth="2.4" />
    </svg>
  )
}

/** Plinko: peg pyramid with a ball dropping into it. */
function PlinkoIcon({ className, style }: IconProps): ReactElement {
  return (
    <svg {...BASE} className={className} style={style} aria-hidden="true" focusable="false">
      <circle cx="12" cy="3.6" r="1.6" />
      <g fill="currentColor" stroke="none">
        <circle cx="12" cy="9" r="1.15" />
        <circle cx="8.4" cy="13.4" r="1.15" />
        <circle cx="15.6" cy="13.4" r="1.15" />
        <circle cx="4.8" cy="17.8" r="1.15" />
        <circle cx="12" cy="17.8" r="1.15" />
        <circle cx="19.2" cy="17.8" r="1.15" />
      </g>
    </svg>
  )
}

/** Wheel: segmented fortune wheel with a hub. */
function WheelIcon({ className, style }: IconProps): ReactElement {
  return (
    <svg {...BASE} className={className} style={style} aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2" />
      {/* Spokes stop short of the hub so the centre stays legible at 16px. */}
      <path d="M12 3v6.9M12 14.1V21M3 12h6.9M14.1 12H21" />
    </svg>
  )
}

/** Crash: a rising curve that bursts at the peak. */
function CrashIcon({ className, style }: IconProps): ReactElement {
  return (
    <svg {...BASE} className={className} style={style} aria-hidden="true" focusable="false">
      <path d="M3 19c3.4 0 6.2-1.7 8.2-4.2S14.8 8.6 16.4 6" />
      {/* Burst at the top of the curve */}
      <path d="M17.6 4.2 21 2l-1.4 3.7L21 9l-3.6-1.5L14 9l1.2-3.4L14 2.4l3.6 1.8Z" />
    </svg>
  )
}

const ICONS: Record<GameSlug, (props: IconProps) => ReactElement> = {
  dice: DiceIcon,
  limbo: LimboIcon,
  mines: MinesIcon,
  plinko: PlinkoIcon,
  wheel: WheelIcon,
  crash: CrashIcon,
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
