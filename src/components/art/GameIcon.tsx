'use client'

import { useId, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import type { GameSlug } from './GameArt'

/**
 * Filled game marks for the sidebar. Each one carries its own color so a row of
 * six stays distinct at 20px, instead of a set of hairline strokes.
 */

function Mark({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

function DiceIcon(props: { className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '')
  return (
    <Mark {...props}>
      <defs>
        <linearGradient id={id} x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE58A" />
          <stop offset="1" stopColor="#E8940A" />
        </linearGradient>
      </defs>
      <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.2" fill={`url(#${id})`} />
      <path d="M6.2 7.2c1.4-1.3 3.4-2 5.8-2 2.4 0 4.2.6 5.6 1.6" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" strokeLinecap="round" />
      <g fill="#7A3E00">
        <circle cx="8" cy="8.2" r="1.35" />
        <circle cx="12" cy="12" r="1.35" />
        <circle cx="16" cy="15.8" r="1.35" />
        <circle cx="16" cy="8.2" r="1.35" />
        <circle cx="8" cy="15.8" r="1.35" />
      </g>
    </Mark>
  )
}

function LimboIcon(props: { className?: string; style?: CSSProperties }) {
  const body = useId().replace(/:/g, '')
  const fire = useId().replace(/:/g, '')
  return (
    <Mark {...props}>
      <defs>
        <linearGradient id={body} x1="12" y1="2" x2="12" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#C7DBFF" />
          <stop offset="1" stopColor="#3B6BFF" />
        </linearGradient>
        <linearGradient id={fire} x1="12" y1="16" x2="12" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE08A" />
          <stop offset="1" stopColor="#FF4D1A" />
        </linearGradient>
      </defs>
      <path d="M12 22.6c-2-1.7-3-3.2-3-4.6 0-1.8 1.3-2.6 3-3.8 1.7 1.2 3 2 3 3.8 0 1.4-1 2.9-3 4.6Z" fill={`url(#${fire})`} />
      <path d="M8.2 12.4 5 15.4v2.6l3.2-2.3Z" fill="#8FB4FF" />
      <path d="M15.8 12.4 19 15.4v2.6l-3.2-2.3Z" fill="#8FB4FF" />
      <path d="M12 1.6c2.4 2.5 3.8 5.4 3.8 8.6v6.2L12 18.6 8.2 16.4V10.2c0-3.2 1.4-6.1 3.8-8.6Z" fill={`url(#${body})`} />
      <path d="M12 2.4c-1.2 1.6-2 3.4-2.4 5.4" stroke="#fff" strokeOpacity=".7" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="12" cy="9.2" r="1.7" fill="#fff" />
      <circle cx="12" cy="9.2" r=".75" fill="#1E3A8A" />
    </Mark>
  )
}

function MinesIcon(props: { className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '')
  return (
    <Mark {...props}>
      <defs>
        <linearGradient id={id} x1="6" y1="3" x2="18" y2="22" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7DFFC3" />
          <stop offset=".45" stopColor="#1FCB86" />
          <stop offset="1" stopColor="#0B8F62" />
        </linearGradient>
      </defs>
      <path d="M12 1.6 20.4 8.8 12 22.4 3.6 8.8Z" fill={`url(#${id})`} />
      <path d="M12 1.6 8 8.8 12 22.4 16 8.8Z" fill="#fff" fillOpacity=".28" />
      <path d="M3.6 8.8h16.8" stroke="#fff" strokeOpacity=".45" strokeWidth="1" />
      <path d="M9.2 4.2c.8 1.2 1.4 2.6 1.6 4.2" stroke="#fff" strokeOpacity=".75" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M18.2 2.2 19.4 4.6 21.8 5.2 19.6 6.2 18.6 8.6 17.4 6.4 15 5.4 17.2 4.4Z" fill="#FFE08A" />
    </Mark>
  )
}

function PlinkoIcon(props: { className?: string; style?: CSSProperties }) {
  const id = useId().replace(/:/g, '')
  return (
    <Mark {...props}>
      <defs>
        <linearGradient id={id} x1="12" y1="1" x2="12" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFD0E4" />
          <stop offset="1" stopColor="#FF3D8A" />
        </linearGradient>
      </defs>
      <path d="M12 6.2 21.2 21.2H2.8Z" fill="#3A2148" />
      <path d="M12 8.4 18.6 19.6H5.4Z" fill="#FF6B9D" fillOpacity=".18" />
      <g fill="#FFD6E8">
        <circle cx="12" cy="11.2" r="1.15" />
        <circle cx="9.1" cy="15.2" r="1.15" />
        <circle cx="14.9" cy="15.2" r="1.15" />
        <circle cx="6.4" cy="19.1" r="1.15" />
        <circle cx="12" cy="19.1" r="1.15" />
        <circle cx="17.6" cy="19.1" r="1.15" />
      </g>
      <circle cx="12" cy="4.3" r="2.35" fill={`url(#${id})`} />
      <path d="M11 3.1c.3.9.3 1.6.1 2.2" stroke="#fff" strokeOpacity=".8" strokeWidth="1" strokeLinecap="round" />
    </Mark>
  )
}

function WheelIcon(props: { className?: string; style?: CSSProperties }) {
  const slices = ['#FFD166', '#FF5C8A', '#7C5CFF', '#38BDF8', '#3DDC97', '#FF6A3D']
  const r = 8.2
  const cx = 12
  const cy = 12.8
  const pt = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180
    return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)]
  }
  return (
    <Mark {...props}>
      <path d="M12 1.15 14.15 4.55H9.85Z" fill="#FFE08A" />
      {slices.map((fill, i) => {
        const [x1, y1] = pt(i * 60)
        const [x2, y2] = pt((i + 1) * 60)
        return <path key={fill} d={`M${cx} ${cy} L${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`} fill={fill} />
      })}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="#FFE08A" strokeWidth="1.3" />
      <circle cx={cx} cy={cy} r="2.35" fill="#fff" />
      <circle cx={cx} cy={cy} r="1.15" fill="#7C5CFF" />
    </Mark>
  )
}

function CrashIcon(props: { className?: string; style?: CSSProperties }) {
  const body = useId().replace(/:/g, '')
  const fire = useId().replace(/:/g, '')
  return (
    <Mark {...props}>
      <defs>
        <linearGradient id={body} x1="12" y1="2" x2="12" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFB4A2" />
          <stop offset="1" stopColor="#FF3B3B" />
        </linearGradient>
        <linearGradient id={fire} x1="12" y1="16" x2="12" y2="23" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FFE08A" />
          <stop offset="1" stopColor="#FF7A00" />
        </linearGradient>
      </defs>
      <g transform="rotate(-38 12 12)">
        <path d="M12 22.4c-1.8-1.5-2.7-2.9-2.7-4.2 0-1.6 1.2-2.3 2.7-3.4 1.5 1.1 2.7 1.8 2.7 3.4 0 1.3-.9 2.7-2.7 4.2Z" fill={`url(#${fire})`} />
        <path d="M8.4 12.6 5.4 15.4v2.4l3-2.1Z" fill="#FF8A7A" />
        <path d="M15.6 12.6 18.6 15.4v2.4l-3-2.1Z" fill="#FF8A7A" />
        <path d="M12 1.8c2.2 2.3 3.5 5 3.5 8v5.8L12 17.8 8.5 15.6V9.8c0-3 1.3-5.7 3.5-8Z" fill={`url(#${body})`} />
        <circle cx="12" cy="9" r="1.45" fill="#fff" />
      </g>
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
