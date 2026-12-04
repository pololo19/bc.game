import type { ReactElement } from 'react'
import { cn } from '@/lib/utils'

/* -------------------------------------------------------------------------- */
/*  Deterministic hashing                                                      */
/* -------------------------------------------------------------------------- */

/**
 * FNV-1a (32-bit). Pure, dependency-free and identical on server and client —
 * every "random-looking" value in this file is derived from it so that SSR and
 * hydration always agree. Never replace this with Math.random()/Date.now().
 */
function fnv1a(input: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Stable, DOM-safe id fragment for gradient/clip references. */
function uid(prefix: string, seed: string): string {
  return `${prefix}${fnv1a(seed).toString(36)}`
}

/* -------------------------------------------------------------------------- */
/*  CoinIcon                                                                   */
/* -------------------------------------------------------------------------- */

type Ramp = readonly [light: string, base: string, dark: string]

const COIN_RAMPS: Record<string, Ramp> = {
  ETH: ['#9aabf5', '#627eea', '#3a55c8'],
  BNB: ['#f8d06b', '#f3ba2f', '#c99412'],
  MATIC: ['#b58cff', '#8247e5', '#5a2ea8'],
  AVAX: ['#ff7a7b', '#e84142', '#a81f20'],
  FTM: ['#6b9bff', '#1969ff', '#0d3fa0'],
  CRO: ['#4d7ec7', '#002d74', '#001845'],
  TRX: ['#ff6b78', '#ff0013', '#b3000d'],
  USDT: ['#4fd3a6', '#26a17b', '#147054'],
  USDC: ['#5b9fef', '#2775ca', '#1a4f8c'],
}

const NEUTRAL_RAMP: Ramp = ['#8b95a7', '#6b7382', '#454c59']

const COIN_GLYPHS: Record<string, ReactElement> = {
  ETH: (
    <g fill="#fff">
      <path d="M16 4 9.4 16 16 19.9Z" opacity=".6" />
      <path d="M16 4 22.6 16 16 19.9Z" opacity=".95" />
      <path d="M16 21.2 9.4 17.3 16 27.4Z" opacity=".6" />
      <path d="M16 21.2 22.6 17.3 16 27.4Z" opacity=".95" />
    </g>
  ),
  USDT: (
    <g>
      <ellipse
        cx="16"
        cy="15"
        rx="6.6"
        ry="2.7"
        fill="none"
        stroke="#fff"
        strokeOpacity=".8"
        strokeWidth="1.5"
      />
      <path d="M9.4 8.2h13.2v3.7h-4.7v13.9h-3.8V11.9H9.4Z" fill="#fff" />
    </g>
  ),
  USDC: (
    <g fill="#fff">
      <circle cx="16" cy="16" r="7.2" fill="none" stroke="#fff" strokeWidth="1.8" />
      <path d="M16 9.2v13.6M13.2 12.2h4.2c1.5 0 2.6.9 2.6 2.2S18.9 16.6 17.4 16.6H13.2M13.2 16.6h4.4c1.6 0 2.8.9 2.8 2.3s-1.2 2.3-2.8 2.3H13.2" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  ),
  BNB: (
    <g fill="#fff">
      <path d="M16 6.5 20.8 11.3 16 16.1 11.2 11.3 16 6.5z" />
      <path d="M7.8 14.2 12 18.4 7.8 22.6 3.6 18.4 7.8 14.2z" opacity=".85" />
      <path d="M24.2 14.2 28.4 18.4 24.2 22.6 20 18.4 24.2 14.2z" opacity=".85" />
      <path d="M16 17.4 20.2 21.6 16 25.8 11.8 21.6 16 17.4z" />
    </g>
  ),
  MATIC: (
    <g fill="#fff">
      <path d="M10.2 12.2 16 8.8l5.8 3.4v6.8L16 22.4l-5.8-3.4V12.2z" opacity=".95" />
      <path d="M12.4 13.4 16 11.3l3.6 2.1v4.2L16 19.7l-3.6-2.1v-4.2z" opacity=".55" />
    </g>
  ),
  AVAX: (
    <g fill="#fff">
      <path d="M16 7.2 22.8 24.2h-3.6l-1.4-3.4h-7.6l-1.4 3.4H5.2L16 7.2z" />
      <path d="M13.2 17.2h5.6L16 11.4 13.2 17.2z" opacity=".55" />
    </g>
  ),
  FTM: (
    <g fill="#fff">
      <circle cx="16" cy="16" r="7.4" fill="none" stroke="#fff" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="2.4" />
      <path d="M16 8.8v3.2M16 20v3.2M8.8 16h3.2M20 16h3.2" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  ),
  CRO: (
    <g fill="#fff">
      <path d="M16 6.2 23.4 10.4v8.4L16 22.8 8.6 18.8v-8.4L16 6.2z" opacity=".95" />
      <path d="M16 10.2 20.2 12.6v4.8L16 19.8 11.8 17.4v-4.8L16 10.2z" opacity=".5" />
    </g>
  ),
  TRX: (
    <g fill="#fff">
      <path d="M8.2 8.4h15.6l-7.8 15.2L8.2 8.4z" opacity=".95" />
      <path d="M12.2 10.2h7.6L16 18.4 12.2 10.2z" opacity=".55" />
    </g>
  ),
}

export function CoinIcon({
  code,
  className,
}: {
  code: string
  className?: string
}): ReactElement {
  const key = typeof code === 'string' ? code.trim().toUpperCase() : ''
  const glyph = COIN_GLYPHS[key]
  const [light, base, dark] = COIN_RAMPS[key] ?? NEUTRAL_RAMP
  const id = uid('ci', glyph ? key : 'fallback')
  const initial = key.charAt(0) || '?'

  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      className={cn('block shrink-0', className)}
    >
      <defs>
        <linearGradient id={`${id}-b`} x1="16" y1="1" x2="16" y2="31" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={light} />
          <stop offset=".52" stopColor={base} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <linearGradient id={`${id}-h`} x1="16" y1="2" x2="16" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity=".5" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="15" fill={`url(#${id}-b)`} />
      <ellipse cx="16" cy="11" rx="12.4" ry="8.8" fill={`url(#${id}-h)`} />
      <circle cx="16" cy="16" r="14.4" fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1" />
      <circle cx="16" cy="16" r="15" fill="none" stroke="#000" strokeOpacity=".28" strokeWidth="1" />
      {glyph ?? (
        <text
          x="16"
          y="16.4"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize="14"
          fontWeight="700"
          fill="#fff"
        >
          {initial}
        </text>
      )}
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  VipBadge                                                                   */
/* -------------------------------------------------------------------------- */

interface Tier {
  readonly light: string
  readonly base: string
  readonly dark: string
  readonly ink: string
}

const TIERS: readonly Tier[] = [
  { light: '#d69a63', base: '#a1663a', dark: '#66391b', ink: '#fff5ec' }, // Bronze
  { light: '#eef1f5', base: '#c0c6cf', dark: '#79828f', ink: '#20242e' }, // Silver
  { light: '#ffe89a', base: '#f6c945', dark: '#a8830c', ink: '#241a00' }, // Gold
  { light: '#c9f3fb', base: '#7fd7e8', dark: '#358ea3', ink: '#062a33' }, // Platinum
  { light: '#a8c2ff', base: '#5b8cff', dark: '#2a4fbd', ink: '#f2f6ff' }, // Diamond
  { light: '#d6c0ff', base: '#a479ff', dark: '#5f34c0', ink: '#f7f2ff' }, // Obsidian
]

const HEX_MAIN = 'M20 4.8 33.1 12.4V29.6L20 37.2 6.9 29.6V12.4Z'
const HEX_RING = 'M20 1.7 35.8 10.8V31.2L20 40.3 4.2 31.2V10.8Z'
const HEX_BEVEL = 'M20 8 30.5 14.1V27.9L20 34 9.5 27.9V14.1Z'

export function VipBadge({
  level,
  className,
}: {
  level: number
  className?: string
}): ReactElement {
  const safe = Number.isFinite(level) ? Math.round(level) : 0
  const lv = Math.min(5, Math.max(0, safe))
  const tier = TIERS[lv] ?? TIERS[0]
  const id = uid('vip', `tier-${lv}`)

  return (
    <svg
      viewBox="0 0 40 42"
      aria-hidden="true"
      focusable="false"
      className={cn('block shrink-0', className)}
    >
      <defs>
        <linearGradient id={`${id}-f`} x1="20" y1="4" x2="20" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={tier.light} />
          <stop offset=".46" stopColor={tier.base} />
          <stop offset="1" stopColor={tier.dark} />
        </linearGradient>
        <linearGradient id={`${id}-s`} x1="6" y1="3" x2="31" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".72" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-g`} cx="20" cy="21" r="20" gradientUnits="userSpaceOnUse">
          <stop offset=".5" stopColor={tier.base} stopOpacity=".5" />
          <stop offset="1" stopColor={tier.base} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-c`}>
          <path d={HEX_MAIN} />
        </clipPath>
      </defs>
      {lv >= 5 && <circle cx="20" cy="21" r="20" fill={`url(#${id}-g)`} />}
      {lv >= 3 && (
        <path
          d={HEX_RING}
          fill="none"
          stroke={tier.light}
          strokeOpacity={lv >= 5 ? '.7' : '.45'}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
      <path
        d={HEX_MAIN}
        fill={`url(#${id}-f)`}
        stroke={`url(#${id}-f)`}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <g clipPath={`url(#${id}-c)`}>
        <path d="M-4-4H44V13L-4 31Z" fill={`url(#${id}-s)`} />
      </g>
      <path
        d={HEX_MAIN}
        fill="none"
        stroke="#fff"
        strokeOpacity=".38"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d={HEX_BEVEL}
        fill="none"
        stroke="#000"
        strokeOpacity=".2"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <text
        x="20"
        y="21.6"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="15"
        fontWeight="800"
        fill={tier.ink}
      >
        {lv}
      </text>
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  Avatar                                                                     */
/* -------------------------------------------------------------------------- */

const CELL = 4.4
const PAD = 5

export function Avatar({
  name,
  size = 32,
  className,
}: {
  name: string
  size?: number
  className?: string
}): ReactElement {
  const seed = typeof name === 'string' ? name : ''
  const hash = fnv1a(seed)
  const glyphBits = fnv1a(`${seed}#glyph`)
  const px = Number.isFinite(size) && size > 0 ? size : 32

  const hue = hash % 360
  const hueB = (hue + 46 + (hash % 40)) % 360
  const from = `hsl(${hue} 72% 60%)`
  const to = `hsl(${hueB} 68% 34%)`
  const block = `hsl(${hue} 92% 95%)`
  const id = `av${hash.toString(36)}`

  const cells: ReactElement[] = []
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 3; col++) {
      if (((glyphBits >>> (row * 3 + col)) & 1) === 0) continue
      const y = PAD + row * CELL
      cells.push(
        <rect key={`${row}.${col}`} x={PAD + col * CELL} y={y} width={CELL} height={CELL} rx="1.1" />,
      )
      if (col < 2) {
        cells.push(
          <rect
            key={`${row}.${col}m`}
            x={PAD + (4 - col) * CELL}
            y={y}
            width={CELL}
            height={CELL}
            rx="1.1"
          />,
        )
      }
    }
  }

  return (
    <svg
      viewBox="0 0 32 32"
      width={px}
      height={px}
      aria-hidden="true"
      focusable="false"
      className={cn('block shrink-0', className)}
    >
      <defs>
        <linearGradient id={`${id}-b`} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
        <radialGradient id={`${id}-l`} cx="9" cy="7" r="20" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity=".38" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-c`}>
          <circle cx="16" cy="16" r="16" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-c)`}>
        <rect width="32" height="32" fill={`url(#${id}-b)`} />
        <rect width="32" height="32" fill={`url(#${id}-l)`} />
        <g fill="#000" fillOpacity=".22" transform="translate(0 .8)">
          {cells}
        </g>
        <g fill={block} fillOpacity=".94">
          {cells}
        </g>
      </g>
      <circle cx="16" cy="16" r="15.4" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="1.2" />
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  BrandMark                                                                  */
/* -------------------------------------------------------------------------- */

/** Four-point star with concave sides — the shared "lucky" spark. */
function spark(cx: number, cy: number, r: number): string {
  const w = r * 0.26
  return `M${cx} ${cy - r}Q${cx + w} ${cy - w} ${cx + r} ${cy}Q${cx + w} ${cy + w} ${cx} ${cy + r}Q${cx - w} ${cy + w} ${cx - r} ${cy}Q${cx - w} ${cy - w} ${cx} ${cy - r}Z`
}

// Pointy-top hexagon around (16,16). Stroked with its own fill at 2.2 and a
// round linejoin, which rounds the six corners without hand-rolled arcs.
const BRAND_HEX = 'M16 2.6 28 9.4V22.6L16 29.4 4 22.6V9.4Z'
const BRAND_BEVEL = 'M16 6.4 24.7 11.3V20.7L16 25.6 7.3 20.7V11.3Z'

/**
 * The product logo: a brand-green hex shield with an L monogram and a spark.
 * Reads cleanly at 32px, which is the size the sidebar rail renders it at.
 */
export function BrandMark({ className }: { className?: string }): ReactElement {
  const id = uid('bm', 'lucky')

  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      className={cn('block shrink-0', className)}
    >
      <defs>
        <linearGradient id={`${id}-f`} x1="6" y1="2" x2="26" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#7dffb9" />
          <stop offset=".42" stopColor="#22e07a" />
          <stop offset="1" stopColor="#0c8d47" />
        </linearGradient>
        <linearGradient id={`${id}-s`} x1="4" y1="1" x2="24" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity=".62" />
          <stop offset=".7" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={`${id}-g`} cx="16" cy="16" r="16" gradientUnits="userSpaceOnUse">
          <stop offset=".55" stopColor="#22e07a" stopOpacity=".45" />
          <stop offset="1" stopColor="#22e07a" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-c`}>
          <path d={BRAND_HEX} />
        </clipPath>
      </defs>

      <circle cx="16" cy="16" r="16" fill={`url(#${id}-g)`} />
      <path
        d={BRAND_HEX}
        fill={`url(#${id}-f)`}
        stroke={`url(#${id}-f)`}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Sheen across the lit corner, clipped to the shield. */}
      <g clipPath={`url(#${id}-c)`}>
        <path d="M-4-4H36V11L-4 27Z" fill={`url(#${id}-s)`} />
      </g>
      <path
        d={BRAND_BEVEL}
        fill="none"
        stroke="#04240f"
        strokeOpacity=".16"
        strokeWidth="1"
        strokeLinejoin="round"
      />

      {/* L monogram, drilled into the shield rather than sitting on top of it. */}
      <g
        fill="none"
        stroke="#04240f"
        strokeOpacity=".9"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M11.2 9.4v11.2h6.6" />
      </g>
      <path d={spark(20.3, 11.6, 3.6)} fill="#04240f" fillOpacity=".9" />
      <path d={spark(20.3, 11.6, 1.6)} fill="#c9ffe2" fillOpacity=".8" />
      <path
        d={BRAND_HEX}
        fill="none"
        stroke="#fff"
        strokeOpacity=".34"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  FlagIcon                                                                   */
/* -------------------------------------------------------------------------- */

const FLAG_X = 1.5
const FLAG_Y = 4.5
const FLAG_W = 21
const FLAG_H = 15

/** Equal vertical or horizontal bands — covers most of the world's flags. */
function Bands({ dir, colors }: { dir: 'h' | 'v'; colors: readonly string[] }): ReactElement {
  const n = colors.length
  return (
    <>
      {colors.map((c, i) =>
        dir === 'v' ? (
          <rect
            key={`${i}${c}`}
            x={FLAG_X + (FLAG_W / n) * i}
            y={FLAG_Y}
            width={FLAG_W / n}
            height={FLAG_H}
            fill={c}
          />
        ) : (
          <rect
            key={`${i}${c}`}
            x={FLAG_X}
            y={FLAG_Y + (FLAG_H / n) * i}
            width={FLAG_W}
            height={FLAG_H / n}
            fill={c}
          />
        ),
      )}
    </>
  )
}

const FLAG_FIELD = (
  <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#f4f6fa" />
)

// Unit five-point star (outer radius 1, inner 0.382) centred on the origin, so
// flags place it with a translate/scale instead of trigonometry at render time.
const STAR_UNIT =
  'M0-1 .2245-.309 .951-.309 .363 .118 .588 .809 0 .382-.588 .809-.363 .118-.951-.309-.2245-.309Z'

const US_STRIPES = [0, 1, 2, 3, 4, 5, 6]

/**
 * Simplified, geometric flags — recognisable at 20px, never photo-accurate.
 * Anything not listed falls through to the globe, so this map can stay small.
 */
const FLAG_ART: Record<string, ReactElement> = {
  en: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#1e3fa8" />
      <g strokeLinecap="butt">
        <path d="M1.5 4.5 22.5 19.5M22.5 4.5 1.5 19.5" stroke="#f4f6fa" strokeWidth="4.4" />
        <path d="M1.5 4.5 22.5 19.5M22.5 4.5 1.5 19.5" stroke="#d8213b" strokeWidth="1.8" />
        <path d="M12 4.5v15M1.5 12h21" stroke="#f4f6fa" strokeWidth="6" />
        <path d="M12 4.5v15M1.5 12h21" stroke="#d8213b" strokeWidth="3.2" />
      </g>
    </>
  ),
  us: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#f4f6fa" />
      <g fill="#d8213b">
        {US_STRIPES.map((i) => (
          <rect key={i} x={FLAG_X} y={FLAG_Y + i * 2.31} width={FLAG_W} height="1.15" />
        ))}
      </g>
      <rect x={FLAG_X} y={FLAG_Y} width="9.6" height="8.08" fill="#1e3fa8" />
      <g fill="#f4f6fa">
        <circle cx="4.4" cy="6.6" r="0.7" />
        <circle cx="8" cy="6.6" r="0.7" />
        <circle cx="6.2" cy="9.4" r="0.7" />
        <circle cx="9.8" cy="9.4" r="0.7" />
        <circle cx="4.4" cy="9.4" r="0.7" />
      </g>
    </>
  ),
  es: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#c8102e" />
      <rect x={FLAG_X} y={FLAG_Y + 3.75} width={FLAG_W} height="7.5" fill="#f6c945" />
      <rect x="5.4" y="10" width="2.6" height="4" rx="0.6" fill="#c8102e" opacity=".85" />
    </>
  ),
  fr: <Bands dir="v" colors={['#1e3fa8', '#f4f6fa', '#d8213b']} />,
  it: <Bands dir="v" colors={['#12925a', '#f4f6fa', '#d8213b']} />,
  de: <Bands dir="h" colors={['#1b1b1f', '#d8213b', '#f6c945']} />,
  ru: <Bands dir="h" colors={['#f4f6fa', '#2f5fc0', '#d8213b']} />,
  nl: <Bands dir="h" colors={['#d8213b', '#f4f6fa', '#2f5fc0']} />,
  id: <Bands dir="h" colors={['#d8213b', '#f4f6fa']} />,
  pl: <Bands dir="h" colors={['#f4f6fa', '#d8213b']} />,
  hi: (
    <>
      <Bands dir="h" colors={['#ff9933', '#f4f6fa', '#12925a']} />
      <circle cx="12" cy="12" r="2.1" fill="none" stroke="#1a3a8f" strokeWidth="0.9" />
    </>
  ),
  pt: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#c8102e" />
      <rect x={FLAG_X} y={FLAG_Y} width="8.4" height={FLAG_H} fill="#06703b" />
      <circle cx="9.9" cy="12" r="3" fill="#f6c945" />
      <circle cx="9.9" cy="12" r="1.5" fill="#c8102e" />
    </>
  ),
  br: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#0f8f4a" />
      <path d="M12 5.8 21.2 12 12 18.2 2.8 12Z" fill="#f6c945" />
      <circle cx="12" cy="12" r="3.2" fill="#1c3b8f" />
      <path d="M9.2 11.2A6 6 0 0 0 14.9 13.6" fill="none" stroke="#f4f6fa" strokeWidth="0.9" />
    </>
  ),
  ja: (
    <>
      {FLAG_FIELD}
      <circle cx="12" cy="12" r="4.2" fill="#d8213b" />
    </>
  ),
  zh: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#d8213b" />
      <g fill="#f6c945">
        <path d={STAR_UNIT} transform="translate(7 9.6) scale(3)" />
        <path d={STAR_UNIT} transform="translate(12.4 7) scale(1.1)" />
        <path d={STAR_UNIT} transform="translate(14.4 9.4) scale(1.1)" />
        <path d={STAR_UNIT} transform="translate(14.4 12.4) scale(1.1)" />
        <path d={STAR_UNIT} transform="translate(12.4 14.4) scale(1.1)" />
      </g>
    </>
  ),
  ko: (
    <>
      {FLAG_FIELD}
      <circle cx="12" cy="12" r="3.6" fill="#2b52a8" />
      <path
        d="M8.4 12A1.8 1.8 0 0 1 12 12A1.8 1.8 0 0 0 15.6 12A3.6 3.6 0 0 0 8.4 12Z"
        fill="#cd2e3a"
      />
      <g fill="#20242e" opacity=".85">
        <rect x="3.4" y="6.6" width="3.2" height="1" rx=".4" transform="rotate(-33 5 7.1)" />
        <rect x="17.4" y="6.6" width="3.2" height="1" rx=".4" transform="rotate(33 19 7.1)" />
        <rect x="3.4" y="16.4" width="3.2" height="1" rx=".4" transform="rotate(33 5 16.9)" />
        <rect x="17.4" y="16.4" width="3.2" height="1" rx=".4" transform="rotate(-33 19 16.9)" />
      </g>
    </>
  ),
  tr: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#d8213b" />
      <circle cx="9.6" cy="12" r="4" fill="#f4f6fa" />
      <circle cx="11.1" cy="12" r="3.2" fill="#d8213b" />
      <path d={STAR_UNIT} transform="translate(15.4 12) scale(2.2)" fill="#f4f6fa" />
    </>
  ),
  vi: (
    <>
      <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill="#d8213b" />
      <path d={STAR_UNIT} transform="translate(12 12) scale(4.2)" fill="#f6c945" />
    </>
  ),
}

// Language rows are keyed by language, so a few country codes alias onto them.
const FLAG_ALIAS: Record<string, string> = {
  gb: 'en',
  uk: 'en',
  cn: 'zh',
  jp: 'ja',
  kr: 'ko',
  in: 'hi',
  vn: 'vi',
}

/**
 * Rounded-rect flag glyph for a language row. Unknown, malformed or missing
 * codes fall back to a globe — this never throws.
 */
export function FlagIcon({
  code,
  className,
}: {
  code: string
  className?: string
}): ReactElement {
  const raw = typeof code === 'string' ? code.trim().toLowerCase().split(/[-_]/)[0] : ''
  const key = raw && FLAG_ART[raw] ? raw : (FLAG_ALIAS[raw] ?? '')
  const art = key ? FLAG_ART[key] : undefined
  const id = uid('fl', art ? key : 'globe')

  if (!art) {
    return (
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        className={cn('block shrink-0', className)}
      >
        <defs>
          <linearGradient id={`${id}-b`} x1="6" y1="4" x2="18" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#9fb4d6" />
            <stop offset="1" stopColor="#3b4a63" />
          </linearGradient>
        </defs>
        <circle cx="12" cy="12" r="8.4" fill={`url(#${id}-b)`} />
        <g fill="none" stroke="#0b1220" strokeOpacity=".4" strokeWidth="1">
          <path d="M3.6 12h16.8" />
          <ellipse cx="12" cy="12" rx="4.1" ry="8.4" />
          <path d="M5 7.6a13 13 0 0 0 14 0M5 16.4a13 13 0 0 1 14 0" />
        </g>
        <circle cx="12" cy="12" r="8.4" fill="none" stroke="#0b1220" strokeOpacity=".45" strokeWidth="1" />
        <path
          d="M6.6 6.6A7.6 7.6 0 0 1 15 4.4"
          fill="none"
          stroke="#fff"
          strokeOpacity=".45"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      className={cn('block shrink-0', className)}
    >
      <defs>
        <linearGradient id={`${id}-l`} x1="2" y1="4" x2="18" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" stopOpacity=".3" />
          <stop offset=".62" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".18" />
        </linearGradient>
        <clipPath id={`${id}-c`}>
          <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} rx="3" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-c)`}>
        {art}
        <rect x={FLAG_X} y={FLAG_Y} width={FLAG_W} height={FLAG_H} fill={`url(#${id}-l)`} />
      </g>
      <rect
        x={FLAG_X}
        y={FLAG_Y}
        width={FLAG_W}
        height={FLAG_H}
        rx="3"
        fill="none"
        stroke="#05070c"
        strokeOpacity=".45"
        strokeWidth="1"
      />
      <rect
        x={FLAG_X + 0.55}
        y={FLAG_Y + 0.55}
        width={FLAG_W - 1.1}
        height={FLAG_H - 1.1}
        rx="2.5"
        fill="none"
        stroke="#fff"
        strokeOpacity=".2"
        strokeWidth="0.9"
      />
    </svg>
  )
}
