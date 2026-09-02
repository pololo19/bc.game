import type { ReactElement, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type GameSlug = 'dice' | 'limbo' | 'mines' | 'plinko' | 'wheel' | 'crash'

const ACCENT: Record<GameSlug, string> = {
  dice: '#f6c945',
  limbo: '#5b8cff',
  mines: '#43d9a3',
  plinko: '#ff6b9d',
  wheel: '#a479ff',
  crash: '#ff5c5c',
}

/** Hex accent for a game — pair with GameArt for tile glows, borders and gradients. */
export function gameAccent(slug: GameSlug): string {
  return ACCENT[slug]
}

/* ── shared visual language ───────────────────────────────────────────── */

/**
 * The six tiles are one set, not six clip-arts, so everything structural is
 * shared and only the hue changes:
 *
 *   · key light always sits top-left — highlights on upper-left edges, contact
 *     shadow and bevels down-right;
 *   · one background recipe — accent wash, fine grain, particle scatter;
 *   · one corner-radius language (≈1/4 of the short side on plates, fully round
 *     on caps) and one stroke ladder — 1.2 structural, 0.9 detail, 1.3 rim;
 *   · one saturation band, so no tile screams louder than its neighbours.
 */
interface Palette {
  /** Light tint of the accent: rim lights, grain, particles. */
  readonly glow: string
  /** Deep shade of the accent: the outer wash. Never pure black. */
  readonly deep: string
  /** Fixed offset so the six particle fields don't line up on the lobby grid. */
  readonly drift: readonly [number, number]
}

const PALETTE: Record<GameSlug, Palette> = {
  dice: { glow: '#ffe9a3', deep: '#6b4a06', drift: [0, 0] },
  limbo: { glow: '#bcd2ff', deep: '#1e3179', drift: [11, -7] },
  mines: { glow: '#a6f3da', deep: '#0d5a46', drift: [-9, 13] },
  plinko: { glow: '#ffc3d8', deep: '#7c2145', drift: [17, 6] },
  wheel: { glow: '#ddccff', deep: '#3f2185', drift: [-15, -11] },
  crash: { glow: '#ffc0b2', deep: '#7c2020', drift: [7, 15] },
}

/**
 * Hand-placed once and reused by all six tiles under a per-game offset. These
 * are hardcoded on purpose: a Math.random() scatter would draw different dots on
 * the server and on the client and blow up hydration.
 */
const SCATTER: readonly (readonly [x: number, y: number, r: number, o: number])[] = [
  [11, 14, 1.5, 0.5],
  [29, 7, 0.9, 0.32],
  [46, 21, 0.7, 0.26],
  [67, 9, 1.2, 0.38],
  [92, 17, 1, 0.45],
  [107, 33, 0.8, 0.28],
  [16, 39, 0.85, 0.28],
  [38, 57, 0.6, 0.2],
  [101, 58, 1.3, 0.36],
  [8, 72, 1.1, 0.3],
  [113, 79, 0.7, 0.24],
  [27, 96, 1, 0.28],
  [55, 110, 0.8, 0.22],
  [79, 101, 0.9, 0.26],
  [96, 113, 1.2, 0.24],
  [44, 87, 0.6, 0.18],
]

/** The one sparkle shape the set shares: four points, concave sides. */
function sparkle(cx: number, cy: number, r: number): string {
  const w = r * 0.26
  return `M${cx} ${cy - r}Q${cx + w} ${cy - w} ${cx + r} ${cy}Q${cx + w} ${cy + w} ${cx} ${cy + r}Q${cx - w} ${cy + w} ${cx - r} ${cy}Q${cx - w} ${cy - w} ${cx} ${cy - r}Z`
}

/**
 * Shared shell. Every id is namespaced `ga-<slug>-*` — six of these inline on
 * one lobby page must never cross-reference each other's gradients, and a
 * duplicate id would silently hand one game another game's paint.
 */
function Art({
  slug,
  className,
  children,
}: {
  slug: GameSlug
  className?: string
  children: ReactNode
}): ReactElement {
  const p = `ga-${slug}`
  const accent = ACCENT[slug]
  const { glow, deep, drift } = PALETTE[slug]

  return (
    <svg
      viewBox="0 0 120 120"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      className={cn('block h-full w-full', className)}
    >
      <defs>
        {/* Wash centred up-left: the whole set is lit from the same corner. */}
        <radialGradient id={`${p}-wash`} cx="32%" cy="18%" r="98%">
          <stop offset="0%" stopColor={glow} stopOpacity="0.28" />
          <stop offset="40%" stopColor={accent} stopOpacity="0.16" />
          <stop offset="100%" stopColor={deep} stopOpacity="0.3" />
        </radialGradient>
        <pattern
          id={`${p}-grain`}
          width="9"
          height="9"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(24)"
        >
          <circle cx="1.4" cy="1.4" r="0.75" fill={glow} fillOpacity="0.07" />
          <circle cx="5.9" cy="5.9" r="0.45" fill={glow} fillOpacity="0.045" />
          <path d="M9 0 0 9" stroke={glow} strokeOpacity="0.03" strokeWidth="0.6" />
        </pattern>
        {/* Contact shadow ramp — every hero object sits on one of these. */}
        <radialGradient id={`${p}-shade`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#04060a" stopOpacity="0.6" />
          <stop offset="58%" stopColor="#04060a" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#04060a" stopOpacity="0" />
        </radialGradient>
        {/* Rim light in user space, so a vertical edge never hits a degenerate
            object bounding box. Brightest at the top-left corner of the tile. */}
        <linearGradient
          id={`${p}-rim`}
          x1="0"
          y1="0"
          x2="112"
          y2="112"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.8" />
          <stop offset="52%" stopColor="#ffffff" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.09" />
        </linearGradient>
        <radialGradient id={`${p}-vign`} cx="36%" cy="28%" r="84%">
          <stop offset="48%" stopColor="#05070c" stopOpacity="0" />
          <stop offset="80%" stopColor="#05070c" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#05070c" stopOpacity="0.6" />
        </radialGradient>
      </defs>

      <rect width="120" height="120" fill={`url(#${p}-wash)`} />
      <rect width="120" height="120" fill={`url(#${p}-grain)`} />
      <g transform={`translate(${drift[0]} ${drift[1]})`} fill={glow}>
        {SCATTER.map(([x, y, r, o]) => (
          <circle key={`sc${x}-${y}`} cx={x} cy={y} r={r} fillOpacity={o} />
        ))}
        <path d={sparkle(98, 26, 4.2)} fillOpacity="0.3" />
        <path d={sparkle(22, 84, 3)} fillOpacity="0.22" />
      </g>

      {children}

      <rect width="120" height="120" fill={`url(#${p}-vign)`} />
    </svg>
  )
}

/* ── dice ─────────────────────────────────────────────────────────────── */

// Pips live in each face's own 34×34 local space; the parent <g> matrix does the
// isometric skew, so a plain <circle> lands on the face as a correct ellipse.
const DICE_TOP_PIPS: readonly (readonly [number, number])[] = [
  [9, 9],
  [25, 9],
  [17, 17],
  [9, 25],
  [25, 25],
]
const DICE_LEFT_PIPS: readonly (readonly [number, number])[] = [
  [9, 9],
  [17, 17],
  [25, 25],
]
const DICE_RIGHT_PIPS: readonly (readonly [number, number])[] = [
  [9, 9],
  [25, 9],
  [9, 25],
  [25, 25],
]

/** A pip is a drilled hole: dark well, ambient bounce down-right, dark lip. */
function DicePip({
  x,
  y,
  r,
  fill,
  bounce,
}: {
  x: number
  y: number
  r: number
  fill: string
  bounce: number
}): ReactElement {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={fill} />
      <circle cx={x + r * 0.3} cy={y + r * 0.34} r={r * 0.36} fill="#ffe9a3" fillOpacity={bounce} />
      <circle cx={x} cy={y} r={r} fill="none" stroke="#241902" strokeOpacity="0.5" strokeWidth="0.7" />
    </g>
  )
}

function DiceArt({ className }: { className?: string }): ReactElement {
  return (
    <Art slug="dice" className={className}>
      <defs>
        <radialGradient id="ga-dice-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffdc72" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#ffdc72" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ga-dice-top" x1="0" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#fff8dc" />
          <stop offset="46%" stopColor="#f8ce54" />
          <stop offset="100%" stopColor="#dda51f" />
        </linearGradient>
        <linearGradient id="ga-dice-left" x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0%" stopColor="#eec04a" />
          <stop offset="100%" stopColor="#9c6f11" />
        </linearGradient>
        <linearGradient id="ga-dice-right" x1="1" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#a2761a" />
          <stop offset="100%" stopColor="#5b3f09" />
        </linearGradient>
        <radialGradient id="ga-dice-pip" cx="62%" cy="68%" r="72%">
          <stop offset="0%" stopColor="#8a6512" />
          <stop offset="100%" stopColor="#382702" />
        </radialGradient>
        <linearGradient id="ga-dice-mini" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#f3d478" />
          <stop offset="100%" stopColor="#a97c17" />
        </linearGradient>
      </defs>

      <ellipse cx="60" cy="54" rx="50" ry="46" fill="url(#ga-dice-halo)" />

      {/* Half-scale die behind the hero: parallax depth, dimmed and desaturated. */}
      <g opacity="0.78">
        <ellipse cx="28" cy="97" rx="17" ry="5" fill="url(#ga-dice-shade)" />
        <path d="M14 74 28 66 42 74 28 82Z" fill="url(#ga-dice-mini)" />
        <path d="M14 74 28 82v13L14 87Z" fill="#8b6212" />
        <path d="M42 74 28 82v13l14-8Z" fill="#573c08" />
        <path
          d="M14 74 28 66 42 74"
          fill="none"
          stroke="url(#ga-dice-rim)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path d="M28 82v13" fill="none" stroke="#3f2c04" strokeOpacity="0.35" strokeWidth="1" />
        <circle cx="28" cy="74" r="2" fill="#4a3406" fillOpacity="0.85" />
        <circle cx="21" cy="88" r="1.7" fill="#2f2103" fillOpacity="0.8" />
      </g>

      <ellipse cx="60" cy="99" rx="33" ry="8.5" fill="url(#ga-dice-shade)" />

      <path d="M30 41 60 24 90 41 60 58Z" fill="url(#ga-dice-top)" />
      <path d="M30 41 60 58 60 92 30 75Z" fill="url(#ga-dice-left)" />
      <path d="M90 41 60 58 60 92 90 75Z" fill="url(#ga-dice-right)" />

      <g transform="matrix(.882 -.5 .882 .5 30 41)">
        {DICE_TOP_PIPS.map(([x, y]) => (
          <DicePip key={`dt${x}-${y}`} x={x} y={y} r={3.4} fill="url(#ga-dice-pip)" bounce={0.3} />
        ))}
      </g>
      <g transform="matrix(.882 .5 0 1 30 41)">
        {DICE_LEFT_PIPS.map(([x, y]) => (
          <DicePip key={`dl${x}-${y}`} x={x} y={y} r={3.3} fill="#3a2905" bounce={0.2} />
        ))}
      </g>
      <g transform="matrix(.882 -.5 0 1 60 58)">
        {DICE_RIGHT_PIPS.map(([x, y]) => (
          <DicePip key={`dr${x}-${y}`} x={x} y={y} r={3.1} fill="#2b1e03" bounce={0.13} />
        ))}
      </g>

      {/* Inner bevel just inside the lit silhouette, then the rim light itself. */}
      <path
        d="M32.8 41.4 60 26.2 87.2 41.4"
        fill="none"
        stroke="#fffbe8"
        strokeOpacity="0.42"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="M30 41 60 24 90 41"
        fill="none"
        stroke="url(#ga-dice-rim)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M30 41v34" fill="none" stroke="url(#ga-dice-rim)" strokeWidth="1.3" />
      {/* Shaded interior edges: the two faces meeting away from the key light. */}
      <path
        d="M60 58v34M90 41 60 58"
        fill="none"
        stroke="#3f2c04"
        strokeOpacity="0.35"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      <g fill="#ffe9a3">
        <path d={sparkle(25, 28, 5.6)} opacity="0.7" />
        <path d={sparkle(100, 76, 3.4)} opacity="0.5" />
      </g>
    </Art>
  )
}

/* ── limbo ────────────────────────────────────────────────────────────── */

const LIMBO_TRAIL = 'M2 118C26 104 42 88 54 68 60 58 64 52 69 47'
// Altitude ladder on the left gutter, thinning out as the multiplier climbs.
const LIMBO_RUNGS: readonly (readonly [y: number, w: number, o: number])[] = [
  [30, 10, 0.5],
  [54, 8, 0.34],
  [78, 6, 0.22],
  [102, 4.5, 0.14],
]

function LimboArt({ className }: { className?: string }): ReactElement {
  return (
    <Art slug="limbo" className={className}>
      <defs>
        <radialGradient id="ga-limbo-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8fb4ff" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#8fb4ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ga-limbo-trail" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#5b8cff" stopOpacity="0" />
          <stop offset="45%" stopColor="#5b8cff" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#dbe8ff" stopOpacity="1" />
        </linearGradient>
        <linearGradient id="ga-limbo-body" x1="0" y1="0" x2="1" y2="0.15">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="34%" stopColor="#e6eefc" />
          <stop offset="72%" stopColor="#aab8d4" />
          <stop offset="100%" stopColor="#6d7c9e" />
        </linearGradient>
        <linearGradient id="ga-limbo-nose" x1="0" y1="0" x2="1" y2="0.2">
          <stop offset="0%" stopColor="#8fb0ff" />
          <stop offset="55%" stopColor="#4d7bf0" />
          <stop offset="100%" stopColor="#274db5" />
        </linearGradient>
        <linearGradient id="ga-limbo-fin" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#79a2ff" />
          <stop offset="100%" stopColor="#264399" />
        </linearGradient>
        <linearGradient id="ga-limbo-flame" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff3c0" />
          <stop offset="45%" stopColor="#ff9f43" />
          <stop offset="100%" stopColor="#ff5c5c" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="ga-limbo-exhaust" cx="50%" cy="24%" r="76%">
          <stop offset="0%" stopColor="#ffd08a" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ff7a3c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ga-limbo-window" cx="34%" cy="28%" r="82%">
          <stop offset="0%" stopColor="#f2f7ff" />
          <stop offset="52%" stopColor="#5f8ce8" />
          <stop offset="100%" stopColor="#1f3f8f" />
        </radialGradient>
      </defs>

      <path
        d="M0 30h120M0 54h120M0 78h120M0 102h120"
        fill="none"
        stroke="#5b8cff"
        strokeOpacity="0.1"
        strokeWidth="1"
      />
      <g stroke="#bcd2ff" strokeLinecap="round">
        {LIMBO_RUNGS.map(([y, w, o]) => (
          <path key={`lr${y}`} d={`M6 ${y}h${w}`} strokeOpacity={o} strokeWidth="1.5" />
        ))}
      </g>

      <path
        d={LIMBO_TRAIL}
        fill="none"
        stroke="url(#ga-limbo-trail)"
        strokeWidth="10"
        strokeLinecap="round"
        opacity="0.3"
      />
      <path
        d={LIMBO_TRAIL}
        fill="none"
        stroke="url(#ga-limbo-trail)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d={LIMBO_TRAIL}
        fill="none"
        stroke="#eaf1ff"
        strokeOpacity="0.55"
        strokeWidth="1.2"
        strokeDasharray="1.5 9"
        strokeLinecap="round"
      />

      <ellipse cx="78" cy="38" rx="38" ry="38" fill="url(#ga-limbo-halo)" />

      <g transform="translate(78 38) rotate(45)">
        {/* Local +x is screen down-right, so this reads as a cast shadow. */}
        <ellipse cx="6" cy="3" rx="11" ry="25" fill="url(#ga-limbo-shade)" opacity="0.75" />
        <ellipse cx="0" cy="22" rx="10" ry="17" fill="url(#ga-limbo-exhaust)" />
        <path d="M-6 11C-8 20-3 28 0 33 3 28 8 20 6 11Z" fill="url(#ga-limbo-flame)" />
        <path d="M-3 12C-4 18-1 23 0 26 1 23 4 18 3 12Z" fill="#fff6d2" opacity="0.9" />
        <path d="M-7 0-15 15-7 12Z" fill="url(#ga-limbo-fin)" />
        <path d="M7 0 15 15 7 12Z" fill="url(#ga-limbo-fin)" />
        <path d="M-7 0-15 15-7 12" fill="none" stroke="#cddcff" strokeOpacity="0.45" strokeWidth="0.9" strokeLinejoin="round" />
        <path d="M0-24C6-16 8-6 8 4v8H-8V4C-8-6-6-16 0-24Z" fill="url(#ga-limbo-body)" />
        <path d="M0-24C4-19 6-14 7-8H-7C-6-14-4-19 0-24Z" fill="url(#ga-limbo-nose)" />
        <path d="M-8 7h16v5H-8Z" fill="#3a5cc4" />
        <path d="M-8 7h16v1.6H-8Z" fill="#7fa2ff" opacity="0.55" />
        <path
          d="M0-24C-6-16-8-6-8 4v8"
          fill="none"
          stroke="url(#ga-limbo-rim)"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M8 4v8"
          fill="none"
          stroke="#5b6b8f"
          strokeOpacity="0.55"
          strokeWidth="0.9"
        />
        <path d="M-4-9h8" fill="none" stroke="#1f3f8f" strokeOpacity="0.35" strokeWidth="0.9" strokeLinecap="round" />
        <circle cx="0" cy="0" r="4.4" fill="url(#ga-limbo-window)" />
        <circle cx="0" cy="0" r="4.4" fill="none" stroke="#cfdeff" strokeOpacity="0.85" strokeWidth="1.2" />
        <circle cx="-1.5" cy="-1.5" r="1.2" fill="#ffffff" opacity="0.7" />
      </g>

      <g fill="#dce8ff">
        <path d={sparkle(30, 22, 4.4)} opacity="0.55" />
        <path d={sparkle(104, 88, 3.2)} opacity="0.35" />
      </g>
    </Art>
  )
}

/* ── mines ────────────────────────────────────────────────────────────── */

const MINE_CLOSED: readonly (readonly [number, number])[] = [
  [17, 17],
  [47, 17],
  [77, 17],
  [17, 47],
  [77, 47],
  [17, 77],
  [47, 77],
]

/**
 * One tile recipe for the whole board: 26px plate, 6.5 radius, lit bevel on the
 * top-left inner edge, shadowed bevel on the bottom-right. The bevels trace the
 * plate's own corner arc inset by 2.4, hence the 4.1 arc radius.
 */
function MineTile({
  x,
  y,
  fill,
  stroke,
}: {
  x: number
  y: number
  fill: string
  stroke: string
}): ReactElement {
  return (
    <g>
      <rect x={x} y={y} width="26" height="26" rx="6.5" fill={fill} stroke={stroke} strokeWidth="1.1" />
      <path
        d={`M${x + 2.4} ${y + 13}L${x + 2.4} ${y + 6.5}A4.1 4.1 0 0 1 ${x + 6.5} ${y + 2.4}L${x + 13} ${y + 2.4}`}
        fill="none"
        stroke="url(#ga-mines-rim)"
        strokeOpacity="0.5"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d={`M${x + 13} ${y + 23.6}L${x + 19.5} ${y + 23.6}A4.1 4.1 0 0 0 ${x + 23.6} ${y + 19.5}L${x + 23.6} ${y + 13}`}
        fill="none"
        stroke="#04070c"
        strokeOpacity="0.32"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </g>
  )
}

function MinesArt({ className }: { className?: string }): ReactElement {
  return (
    <Art slug="mines" className={className}>
      <defs>
        <linearGradient id="ga-mines-tile" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#313b50" />
          <stop offset="100%" stopColor="#141924" />
        </linearGradient>
        <linearGradient id="ga-mines-open" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#1a5044" />
          <stop offset="100%" stopColor="#0a241e" />
        </linearGradient>
        <linearGradient id="ga-mines-danger" x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#452029" />
          <stop offset="100%" stopColor="#170c11" />
        </linearGradient>
        <radialGradient id="ga-mines-gemglow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5cffc6" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#5cffc6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ga-mines-bomb" cx="32%" cy="26%" r="80%">
          <stop offset="0%" stopColor="#69748a" />
          <stop offset="58%" stopColor="#232b3a" />
          <stop offset="100%" stopColor="#080b11" />
        </radialGradient>
        <linearGradient id="ga-mines-cap" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#5d6a80" />
          <stop offset="100%" stopColor="#2c3547" />
        </linearGradient>
      </defs>

      <ellipse cx="60" cy="109" rx="45" ry="7" fill="url(#ga-mines-shade)" />

      {MINE_CLOSED.map(([x, y]) => (
        <MineTile key={`m${x}-${y}`} x={x} y={y} fill="url(#ga-mines-tile)" stroke="#3a465c" />
      ))}

      {/* Detonated tile. */}
      <MineTile x={77} y={77} fill="url(#ga-mines-danger)" stroke="#7d3441" />
      <ellipse cx="90" cy="99.5" rx="9" ry="2.6" fill="#04070c" opacity="0.45" />
      <circle cx="90" cy="92" r="9" fill="url(#ga-mines-bomb)" />
      <ellipse cx="86.4" cy="88.4" rx="3" ry="2.1" fill="#ffffff" opacity="0.34" transform="rotate(-32 86.4 88.4)" />
      <path
        d="M98.6 94.4A9 9 0 0 1 87.4 100.6"
        fill="none"
        stroke="#8fa1bd"
        strokeOpacity="0.45"
        strokeWidth="1.1"
      />
      <path d="M87.9 81.4h4.4v3.2h-4.4Z" fill="url(#ga-mines-cap)" />
      <path d="M90.1 81.6C90.5 77 94 76 96 78.2" fill="none" stroke="#ff9c5c" strokeWidth="1.7" strokeLinecap="round" />
      <path d={sparkle(97, 77.6, 5)} fill="#ffd27a" />
      <path d={sparkle(97, 77.6, 2.2)} fill="#fff6dd" />

      {/* Revealed gem. */}
      <ellipse cx="60" cy="60" rx="27" ry="27" fill="url(#ga-mines-gemglow)" />
      <MineTile x={47} y={47} fill="url(#ga-mines-open)" stroke="#2f8a70" />
      <g>
        <path d="M54.5 53h11l-2.8 6.5h-5.4Z" fill="#d9fff2" />
        <path d="M54.5 53 57.3 59.5H49Z" fill="#8ff0d0" />
        <path d="M65.5 53 71 59.5h-8.3Z" fill="#2fb98e" />
        <path d="M49 59.5h8.3L60 72Z" fill="#43d9a3" />
        <path d="M57.3 59.5h5.4L60 72Z" fill="#7cebc8" />
        <path d="M71 59.5h-8.3L60 72Z" fill="#12735d" />
      </g>
      <path
        d="M54.5 53h11l5.5 6.5-11 12.5-11-12.5Z"
        fill="none"
        stroke="#eafff8"
        strokeOpacity="0.55"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path d={sparkle(56.6, 56.4, 3.2)} fill="#ffffff" opacity="0.9" />
    </Art>
  )
}

/* ── plinko ───────────────────────────────────────────────────────────── */

const PLINKO_ROWS: readonly { readonly y: number; readonly n: number }[] = [
  { y: 26, n: 3 },
  { y: 39, n: 4 },
  { y: 52, n: 5 },
  { y: 65, n: 6 },
  { y: 78, n: 7 },
]

// Flattened once at module scope: pure arithmetic, identical on both sides of
// the hydration boundary.
const PLINKO_PEGS: readonly (readonly [number, number])[] = PLINKO_ROWS.flatMap(({ y, n }) =>
  Array.from({ length: n }, (_unused, i): readonly [number, number] => [
    60 - (n - 1) * 6.25 + i * 12.5,
    y,
  ]),
)

// Payout ramp: hot at the rim, cold in the middle.
const PLINKO_HEAT: readonly number[] = [3, 2, 1, 0, 1, 2, 3]
const PLINKO_FILL: readonly string[] = [
  'url(#ga-plinko-b0)',
  'url(#ga-plinko-b1)',
  'url(#ga-plinko-b2)',
  'url(#ga-plinko-b3)',
]

function PlinkoArt({ className }: { className?: string }): ReactElement {
  return (
    <Art slug="plinko" className={className}>
      <defs>
        <radialGradient id="ga-plinko-peg" cx="32%" cy="26%" r="78%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="56%" stopColor="#b6bfd0" />
          <stop offset="100%" stopColor="#5d6679" />
        </radialGradient>
        <radialGradient id="ga-plinko-ball" cx="30%" cy="24%" r="82%">
          <stop offset="0%" stopColor="#ffe8f1" />
          <stop offset="38%" stopColor="#ff6b9d" />
          <stop offset="100%" stopColor="#93204a" />
        </radialGradient>
        <radialGradient id="ga-plinko-ballglow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ff6b9d" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ff6b9d" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ga-plinko-chute" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#ffb3cd" />
          <stop offset="100%" stopColor="#8e2a4d" />
        </linearGradient>
        <linearGradient id="ga-plinko-b0" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#6b1a3b" />
          <stop offset="100%" stopColor="#2b0b1a" />
        </linearGradient>
        <linearGradient id="ga-plinko-b1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#9c2a55" />
          <stop offset="100%" stopColor="#380f22" />
        </linearGradient>
        <linearGradient id="ga-plinko-b2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e04f80" />
          <stop offset="100%" stopColor="#4d132b" />
        </linearGradient>
        <linearGradient id="ga-plinko-b3" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffc46b" />
          <stop offset="46%" stopColor="#ff6b9d" />
          <stop offset="100%" stopColor="#5e162f" />
        </linearGradient>
      </defs>

      {/* Drop chute. */}
      <path d="M45 10 53 25H67L75 10Z" fill="url(#ga-plinko-chute)" opacity="0.34" />
      <path
        d="M45 10 53 25M75 10 67 25"
        fill="none"
        stroke="url(#ga-plinko-rim)"
        strokeOpacity="0.6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M46.6 10.8 54 24.2M73.4 10.8 66 24.2"
        fill="none"
        stroke="#ff8fb6"
        strokeOpacity="0.45"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      <path d="M60 12v9" fill="none" stroke="#ffd6e5" strokeOpacity="0.5" strokeWidth="1.4" strokeDasharray="2 4" />

      <g fill="#04070c" opacity="0.4">
        {PLINKO_PEGS.map(([x, y]) => (
          <ellipse key={`ps${x}-${y}`} cx={x} cy={y + 2.9} rx="2.3" ry="0.9" />
        ))}
      </g>
      {PLINKO_PEGS.map(([x, y]) => (
        <g key={`pg${x}-${y}`}>
          <circle cx={x} cy={y} r="2.7" fill="url(#ga-plinko-peg)" />
          <circle cx={x} cy={y} r="2.7" fill="none" stroke="#0c1018" strokeOpacity="0.35" strokeWidth="0.6" />
        </g>
      ))}

      {/* Ball plus its two ghosted previous positions. */}
      <circle cx="60" cy="19.5" r="3.2" fill="#ff6b9d" opacity="0.14" />
      <circle cx="66.25" cy="32.5" r="4.1" fill="#ff6b9d" opacity="0.28" />
      <circle cx="60" cy="45.5" r="9" fill="url(#ga-plinko-ballglow)" />
      <circle cx="60" cy="45.5" r="5.3" fill="url(#ga-plinko-ball)" />
      <circle cx="58.1" cy="43.5" r="1.5" fill="#ffffff" opacity="0.8" />
      <path
        d="M55.6 47.9A5.3 5.3 0 0 0 63.2 49.4"
        fill="none"
        stroke="#ffd0e0"
        strokeOpacity="0.4"
        strokeWidth="0.9"
      />

      <ellipse cx="60" cy="111" rx="46" ry="5" fill="url(#ga-plinko-shade)" />
      {PLINKO_HEAT.map((heat, i) => {
        const x = 17.25 + i * 12.5
        return (
          <g key={`pb${x}`}>
            <rect x={x} y="94" width="10.5" height="16" rx="3" fill={PLINKO_FILL[heat]} />
            <rect x={x} y="94" width="10.5" height="2.2" rx="1.1" fill="#ffe4ef" opacity={0.2 + heat * 0.16} />
            <path
              d={`M${x + 1.3} 98.6v7.6`}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.14"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
          </g>
        )
      })}
      <rect x="16" y="111.4" width="88" height="4.6" rx="2.3" fill="#2b1620" />
      <rect x="16" y="111.4" width="88" height="1.2" rx="0.6" fill="#ff9ec0" opacity="0.35" />
    </Art>
  )
}

/* ── wheel ────────────────────────────────────────────────────────────── */

// Twelve 30° wedges around (60,64) r=40, hand-computed so the markup stays
// literal — no Math.sin at render time, nothing to drift between SSR and client.
const WHEEL_SEGMENTS: readonly { d: string; fill: string }[] = [
  { d: 'M60 64 60 24A40 40 0 0 1 80 29.4Z', fill: 'url(#ga-wheel-a)' },
  { d: 'M60 64 80 29.4A40 40 0 0 1 94.6 44Z', fill: 'url(#ga-wheel-b)' },
  { d: 'M60 64 94.6 44A40 40 0 0 1 100 64Z', fill: 'url(#ga-wheel-a)' },
  { d: 'M60 64 100 64A40 40 0 0 1 94.6 84Z', fill: 'url(#ga-wheel-g)' },
  { d: 'M60 64 94.6 84A40 40 0 0 1 80 98.6Z', fill: 'url(#ga-wheel-a)' },
  { d: 'M60 64 80 98.6A40 40 0 0 1 60 104Z', fill: 'url(#ga-wheel-b)' },
  { d: 'M60 64 60 104A40 40 0 0 1 40 98.6Z', fill: 'url(#ga-wheel-a)' },
  { d: 'M60 64 40 98.6A40 40 0 0 1 25.4 84Z', fill: 'url(#ga-wheel-b)' },
  { d: 'M60 64 25.4 84A40 40 0 0 1 20 64Z', fill: 'url(#ga-wheel-a)' },
  { d: 'M60 64 20 64A40 40 0 0 1 25.4 44Z', fill: 'url(#ga-wheel-g)' },
  { d: 'M60 64 25.4 44A40 40 0 0 1 40 29.4Z', fill: 'url(#ga-wheel-a)' },
  { d: 'M60 64 40 29.4A40 40 0 0 1 60 24Z', fill: 'url(#ga-wheel-b)' },
]

// Rim studs on the twelve wedge boundaries, r=36 from the hub. Precomputed.
const WHEEL_STUDS: readonly (readonly [number, number])[] = [
  [60, 28],
  [78, 32.82],
  [91.18, 46],
  [96, 64],
  [91.18, 82],
  [78, 95.18],
  [60, 100],
  [42, 95.18],
  [28.82, 82],
  [24, 64],
  [28.82, 46],
  [42, 32.82],
]

function WheelArt({ className }: { className?: string }): ReactElement {
  return (
    <Art slug="wheel" className={className}>
      <defs>
        <linearGradient id="ga-wheel-a" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#c9adff" />
          <stop offset="100%" stopColor="#6a3fd0" />
        </linearGradient>
        <linearGradient id="ga-wheel-b" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#7149cb" />
          <stop offset="100%" stopColor="#31175c" />
        </linearGradient>
        <linearGradient id="ga-wheel-g" x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#ffe08a" />
          <stop offset="100%" stopColor="#d69a10" />
        </linearGradient>
        <linearGradient id="ga-wheel-bezel" x1="0.1" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#f0e6ff" />
          <stop offset="30%" stopColor="#9a72e8" />
          <stop offset="62%" stopColor="#4a2a9c" />
          <stop offset="100%" stopColor="#2a1450" />
        </linearGradient>
        <radialGradient id="ga-wheel-inner" cx="50%" cy="50%" r="50%">
          <stop offset="62%" stopColor="#150a2c" stopOpacity="0" />
          <stop offset="100%" stopColor="#150a2c" stopOpacity="0.55" />
        </radialGradient>
        <radialGradient id="ga-wheel-spec" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ga-wheel-hub" cx="32%" cy="26%" r="82%">
          <stop offset="0%" stopColor="#f6f1ff" />
          <stop offset="60%" stopColor="#8f68e0" />
          <stop offset="100%" stopColor="#3a1f80" />
        </radialGradient>
        <linearGradient id="ga-wheel-point" x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#fff3cc" />
          <stop offset="48%" stopColor="#f6c945" />
          <stop offset="100%" stopColor="#c98d0b" />
        </linearGradient>
      </defs>

      <ellipse cx="60" cy="110" rx="40" ry="6.5" fill="url(#ga-wheel-shade)" />

      <g stroke="#160c2b" strokeOpacity="0.42" strokeWidth="1">
        {WHEEL_SEGMENTS.map((seg) => (
          <path key={seg.d} d={seg.d} fill={seg.fill} />
        ))}
      </g>
      {/* Inner shading, then a broad specular off the top-left of the disc. */}
      <circle cx="60" cy="64" r="40" fill="url(#ga-wheel-inner)" />
      <ellipse cx="46" cy="47" rx="30" ry="23" fill="url(#ga-wheel-spec)" transform="rotate(-24 46 47)" />

      <circle cx="60" cy="64" r="40" fill="none" stroke="url(#ga-wheel-bezel)" strokeWidth="5.5" />
      <circle cx="60" cy="64" r="42.9" fill="none" stroke="url(#ga-wheel-rim)" strokeWidth="1.2" />
      <circle cx="60" cy="64" r="37.4" fill="none" stroke="#1a0e33" strokeOpacity="0.4" strokeWidth="1" />

      <g>
        {WHEEL_STUDS.map(([x, y]) => (
          <g key={`ws${x}-${y}`}>
            <circle cx={x} cy={y} r="1.9" fill="#f6c945" />
            <circle cx={x - 0.5} cy={y - 0.5} r="0.7" fill="#fff6d8" opacity="0.85" />
          </g>
        ))}
      </g>

      <circle cx="60" cy="64" r="11.4" fill="url(#ga-wheel-hub)" />
      <circle cx="60" cy="64" r="11.4" fill="none" stroke="url(#ga-wheel-rim)" strokeWidth="1.3" />
      <circle cx="60" cy="64" r="4.8" fill="#f6c945" />
      <circle cx="58.8" cy="62.8" r="1.6" fill="#fff6d8" opacity="0.8" />

      {/* Pointer, with its own shadow so it reads as sitting above the disc. */}
      <path d="M62 29 53.5 11h18Z" fill="#120826" opacity="0.45" />
      <path d="M60 27 51 8h18Z" fill="url(#ga-wheel-point)" />
      <path d="M60 27 51 8h18" fill="none" stroke="#fff6d8" strokeOpacity="0.5" strokeWidth="0.9" strokeLinejoin="round" />
      <rect x="50" y="3.6" width="20" height="7.2" rx="3.6" fill="url(#ga-wheel-point)" />
      <rect x="52.8" y="5.2" width="14.4" height="2" rx="1" fill="#fff6d8" opacity="0.75" />
    </Art>
  )
}

/* ── crash ────────────────────────────────────────────────────────────── */

const CRASH_CURVE = 'M8 110C34 108 54 96 68 72 78 55 83 36 86 22'

function CrashArt({ className }: { className?: string }): ReactElement {
  return (
    <Art slug="crash" className={className}>
      <defs>
        <linearGradient id="ga-crash-line" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0%" stopColor="#a83545" />
          <stop offset="45%" stopColor="#ff5c5c" />
          <stop offset="100%" stopColor="#ffc46b" />
        </linearGradient>
        <linearGradient id="ga-crash-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ff7a5c" stopOpacity="0.44" />
          <stop offset="60%" stopColor="#ff5c5c" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#ff5c5c" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="ga-crash-burst" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff4d2" stopOpacity="0.85" />
          <stop offset="34%" stopColor="#ff9a45" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#ff5c5c" stopOpacity="0" />
        </radialGradient>
      </defs>

      <path
        d="M0 34h120M0 60h120M0 86h120M30 0v120M60 0v120M90 0v120"
        fill="none"
        stroke="#ff5c5c"
        strokeOpacity="0.1"
        strokeWidth="1"
      />
      <g stroke="#ff9a8a" strokeOpacity="0.28" strokeWidth="1" strokeLinecap="round">
        <path d="M20 112.5v4M40 112.5v4M60 112.5v4M80 112.5v4M100 112.5v4" />
        <path d="M4 34h5M4 60h5M4 86h5" />
      </g>

      <path d={`${CRASH_CURVE}L86 110 8 110Z`} fill="url(#ga-crash-area)" />
      <ellipse cx="50" cy="111" rx="46" ry="5" fill="url(#ga-crash-shade)" />
      <path d="M86 28V110" fill="none" stroke="#ff9a45" strokeOpacity="0.3" strokeWidth="1" strokeDasharray="2 4" />

      <path d={CRASH_CURVE} fill="none" stroke="#ff5c5c" strokeOpacity="0.2" strokeWidth="11" strokeLinecap="round" />
      <path d={CRASH_CURVE} fill="none" stroke="url(#ga-crash-line)" strokeWidth="4.2" strokeLinecap="round" />
      <path
        d={CRASH_CURVE}
        fill="none"
        stroke="url(#ga-crash-rim)"
        strokeWidth="1.2"
        strokeLinecap="round"
        transform="translate(-0.9 -0.9)"
      />
      <path
        d="M6 110.5h108"
        fill="none"
        stroke="#ff5c5c"
        strokeOpacity="0.32"
        strokeWidth="1.5"
        strokeDasharray="3 4"
        strokeLinecap="round"
      />

      <circle cx="86" cy="22" r="30" fill="url(#ga-crash-burst)" />
      <circle cx="86" cy="22" r="10.5" fill="none" stroke="#ffd9a8" strokeOpacity="0.35" strokeWidth="0.9" />
      <circle cx="86" cy="22" r="16.5" fill="none" stroke="#ffd9a8" strokeOpacity="0.16" strokeWidth="0.9" />
      <path d={sparkle(86, 22, 14)} fill="#ffe9b8" opacity="0.92" />
      <circle cx="86" cy="22" r="4.8" fill="#fffaf0" />
      <circle cx="84.6" cy="20.6" r="1.7" fill="#ffffff" />

      <g fill="#ffb26b">
        <rect x="94" y="35" width="4" height="4" rx="1.2" transform="rotate(24 96 37)" />
        <rect x="73" y="10" width="3.6" height="3.6" rx="1.1" transform="rotate(-18 74.8 11.8)" opacity="0.8" />
        <rect x="94" y="9" width="3" height="3" rx="1" opacity="0.6" />
        <circle cx="70" cy="34" r="1.7" opacity="0.55" />
        <circle cx="97" cy="15" r="1.3" opacity="0.45" />
        <path d="M100 26 106 24 103 30Z" opacity="0.5" />
        <path d="M70 14 65 15 68 19Z" opacity="0.4" />
      </g>
    </Art>
  )
}

/* ── dispatch ─────────────────────────────────────────────────────────── */

const ART: Record<GameSlug, (props: { className?: string }) => ReactElement> = {
  dice: DiceArt,
  limbo: LimboArt,
  mines: MinesArt,
  plinko: PlinkoArt,
  wheel: WheelArt,
  crash: CrashArt,
}

/** Decorative lobby artwork for a game tile. Pure presentation, server-safe. */
export function GameArt({ slug, className }: { slug: GameSlug; className?: string }): ReactElement {
  const Component = ART[slug]
  return <Component className={className} />
}
