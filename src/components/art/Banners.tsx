import type { ReactElement, ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type BannerVariant = 'welcome' | 'vip' | 'fairness' | 'crash'

/**
 * Every coordinate here is a literal: these banners render on the server and
 * hydrate on the client, so nothing may come from Math.random()/Date.now().
 */
const SPARKS: readonly (readonly [number, number, number, number])[] = [
  [42, 46, 2.6, 0.85],
  [96, 176, 1.8, 0.5],
  [148, 34, 2.2, 0.65],
  [212, 198, 3, 0.45],
  [268, 62, 1.6, 0.8],
  [318, 168, 2.4, 0.55],
  [372, 40, 2, 0.7],
  [420, 132, 3.2, 0.4],
  [452, 202, 1.8, 0.75],
  [24, 128, 2, 0.45],
  [186, 108, 1.6, 0.6],
  [346, 218, 2.2, 0.35],
]

function Sparks({ color }: { color: string }): ReactElement {
  return (
    <g>
      {SPARKS.map(([x, y, r, o]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={color} opacity={o} />
      ))}
    </g>
  )
}

function Coin({
  cx,
  cy,
  r,
  fill,
  rim,
  rot,
}: {
  cx: number
  cy: number
  r: number
  fill: string
  rim: string
  rot: number
}): ReactElement {
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rot})`}>
      <circle r={r} fill={fill} />
      <circle r={r * 0.91} fill="none" stroke={rim} strokeOpacity="0.45" strokeWidth={r * 0.12} />
      <path
        d={`M0 ${-r * 0.46}L${r * 0.34} 0L0 ${r * 0.46}L${-r * 0.34} 0Z`}
        fill={rim}
        fillOpacity="0.38"
      />
      <ellipse
        cx={-r * 0.26}
        cy={-r * 0.46}
        rx={r * 0.38}
        ry={r * 0.15}
        fill="#ffffff"
        fillOpacity="0.45"
        transform="rotate(-26)"
      />
    </g>
  )
}

const CONFETTI: readonly (readonly [number, number, number, string])[] = [
  [126, 58, -24, '#22e07a'],
  [172, 190, 38, '#f6c945'],
  [232, 44, 14, '#a479ff'],
  [286, 210, -42, '#22e07a'],
  [404, 76, 26, '#f6c945'],
  [444, 168, -16, '#5b8cff'],
  [86, 116, 52, '#22e07a'],
]

function WelcomeScene(): ReactElement {
  return (
    <>
      <defs>
        <linearGradient id="wel-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#070d0b" />
          <stop offset="0.55" stopColor="#0c2119" />
          <stop offset="1" stopColor="#070a10" />
        </linearGradient>
        <radialGradient id="wel-glow">
          <stop offset="0" stopColor="#22e07a" stopOpacity="0.5" />
          <stop offset="1" stopColor="#22e07a" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="wel-coin" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#9dffcf" />
          <stop offset="0.5" stopColor="#2ce084" />
          <stop offset="1" stopColor="#0d7a44" />
        </linearGradient>
        <linearGradient id="wel-gold" x1="0.2" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#ffeaa8" />
          <stop offset="0.55" stopColor="#f6c945" />
          <stop offset="1" stopColor="#9a6c0c" />
        </linearGradient>
      </defs>
      <rect width="480" height="240" fill="url(#wel-sky)" />
      <ellipse cx="336" cy="106" rx="198" ry="166" fill="url(#wel-glow)" />
      <circle cx="336" cy="112" r="88" fill="none" stroke="#22e07a" strokeOpacity="0.22" />
      <circle
        cx="336"
        cy="112"
        r="126"
        fill="none"
        stroke="#22e07a"
        strokeOpacity="0.14"
        strokeDasharray="6 11"
      />
      {CONFETTI.map(([x, y, rot, fill]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="10"
          height="4"
          rx="2"
          fill={fill}
          opacity="0.75"
          transform={`rotate(${rot} ${x} ${y})`}
        />
      ))}
      <Coin cx={286} cy={146} r={27} fill="url(#wel-gold)" rim="#4a3105" rot={-14} />
      <Coin cx={392} cy={150} r={21} fill="url(#wel-coin)" rim="#04301b" rot={12} />
      <Coin cx={336} cy={110} r={33} fill="url(#wel-coin)" rim="#04301b" rot={-6} />
      <Sparks color="#8affc4" />
    </>
  )
}

function VipScene(): ReactElement {
  return (
    <>
      <defs>
        <linearGradient id="vip-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#232626" />
          <stop offset="0.55" stopColor="#231803" />
          <stop offset="1" stopColor="#0a0810" />
        </linearGradient>
        <radialGradient id="vip-glow">
          <stop offset="0" stopColor="#f6c945" stopOpacity="0.42" />
          <stop offset="1" stopColor="#f6c945" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="vip-metal" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0" stopColor="#fff4c9" />
          <stop offset="0.45" stopColor="#f6c945" />
          <stop offset="1" stopColor="#a3700d" />
        </linearGradient>
        <radialGradient id="vip-gem">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#f6c945" />
        </radialGradient>
      </defs>
      <rect width="480" height="240" fill="url(#vip-sky)" />
      <ellipse cx="348" cy="118" rx="172" ry="150" fill="url(#vip-glow)" />
      <g fill="none" stroke="#f6c945">
        <ellipse cx="332" cy="118" rx="142" ry="52" strokeOpacity="0.3" transform="rotate(-18 332 118)" />
        <ellipse cx="332" cy="118" rx="142" ry="52" strokeOpacity="0.18" transform="rotate(26 332 118)" />
        <circle cx="332" cy="118" r="112" strokeOpacity="0.13" strokeDasharray="4 10" />
      </g>
      <g transform="translate(332 116)">
        <path d="M-52 24L-60-28L-30-6L0-36L30-6L60-28L52 24Z" fill="url(#vip-metal)" />
        <path d="M-52 24L-60-28L-30-6L0-36L0 24Z" fill="#3d2600" fillOpacity="0.16" />
        <rect x="-54" y="28" width="108" height="15" rx="6" fill="url(#vip-metal)" />
        <circle cy="-32" r="6" fill="url(#vip-gem)" />
        <circle cx="-30" cy="-2" r="4.5" fill="url(#vip-gem)" />
        <circle cx="30" cy="-2" r="4.5" fill="url(#vip-gem)" />
        <g fill="#2a1b00" fillOpacity="0.4">
          <circle cx="-26" cy="35" r="3.5" />
          <circle cy="35" r="3.5" />
          <circle cx="26" cy="35" r="3.5" />
        </g>
      </g>
      <g fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M186 78L200 92L186 106" stroke="#f6c945" strokeOpacity="0.55" />
        <path d="M206 78L220 92L206 106" stroke="#f6c945" strokeOpacity="0.3" />
        <path d="M226 78L240 92L226 106" stroke="#f6c945" strokeOpacity="0.15" />
      </g>
      <Sparks color="#ffe08a" />
    </>
  )
}

const HASH_BLOCKS: readonly number[] = [0, 32, 64]
const HASH_W = 62

function FairnessScene(): ReactElement {
  return (
    <>
      <defs>
        <linearGradient id="fai-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#070a12" />
          <stop offset="0.55" stopColor="#0d1734" />
          <stop offset="1" stopColor="#07090f" />
        </linearGradient>
        <radialGradient id="fai-glow">
          <stop offset="0" stopColor="#5b8cff" stopOpacity="0.5" />
          <stop offset="1" stopColor="#5b8cff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fai-shield" x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#9db9ff" />
          <stop offset="0.5" stopColor="#4471e6" />
          <stop offset="1" stopColor="#17307a" />
        </linearGradient>
        <pattern id="fai-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="#5b8cff" strokeOpacity="0.13" />
        </pattern>
      </defs>
      <rect width="480" height="240" fill="url(#fai-sky)" />
      <rect width="480" height="240" fill="url(#fai-grid)" />
      <ellipse cx="326" cy="118" rx="184" ry="152" fill="url(#fai-glow)" />
      <ellipse
        cx="312"
        cy="118"
        rx="126"
        ry="52"
        fill="none"
        stroke="#5b8cff"
        strokeOpacity="0.28"
        transform="rotate(-22 312 118)"
      />
      <g transform="translate(392 76)">
        {HASH_BLOCKS.map((y, i) => (
          <g key={y}>
            <rect
              y={y}
              width={HASH_W}
              height="18"
              rx="6"
              fill="#5b8cff"
              fillOpacity="0.16"
              stroke="#5b8cff"
              strokeOpacity="0.45"
            />
            <path
              d={`M9 ${y + 9}H${HASH_W - 9}`}
              stroke="#a9c4ff"
              strokeOpacity={0.6 - i * 0.15}
              strokeWidth="3"
              strokeLinecap="round"
            />
            {i < HASH_BLOCKS.length - 1 && (
              <path
                d={`M${HASH_W / 2} ${y + 18}V${y + 32}`}
                stroke="#5b8cff"
                strokeOpacity="0.4"
                strokeDasharray="3 4"
              />
            )}
          </g>
        ))}
      </g>
      <g transform="translate(312 118) scale(0.76)">
        <path d="M0-64L57-42V6C57 43 30 65 0 77C-30 65-57 43-57 6V-42Z" fill="url(#fai-shield)" />
        <path
          d="M0-52L46-34V4C46 34 25 52 0 63C-25 52-46 34-46 4V-34Z"
          fill="none"
          stroke="#dfe8ff"
          strokeOpacity="0.35"
        />
        <path
          d="M-23 2L-6 21L25-19"
          fill="none"
          stroke="#eef3ff"
          strokeWidth="9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <Sparks color="#a9c4ff" />
    </>
  )
}

const CRASH_CURVE = 'M14 222C96 218 168 204 226 174S318 116 408 84'

function CrashScene(): ReactElement {
  return (
    <>
      <defs>
        <linearGradient id="cra-sky" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#08090f" />
          <stop offset="0.55" stopColor="#210c12" />
          <stop offset="1" stopColor="#232626" />
        </linearGradient>
        <radialGradient id="cra-glow">
          <stop offset="0" stopColor="#ff5c5c" stopOpacity="0.45" />
          <stop offset="1" stopColor="#ff5c5c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="cra-line" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#f6c945" />
          <stop offset="0.5" stopColor="#ff8a5c" />
          <stop offset="1" stopColor="#ff5c5c" />
        </linearGradient>
        <linearGradient id="cra-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ff5c5c" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ff5c5c" stopOpacity="0" />
        </linearGradient>
        <pattern id="cra-grid" width="32" height="32" patternUnits="userSpaceOnUse">
          <path d="M32 0H0V32" fill="none" stroke="#ff5c5c" strokeOpacity="0.1" />
        </pattern>
        <linearGradient id="cra-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.55" stopColor="#ffffff" />
          <stop offset="0.95" stopColor="#000000" />
        </linearGradient>
        <mask id="cra-mask">
          <rect width="480" height="240" fill="url(#cra-fade)" />
        </mask>
      </defs>
      <rect width="480" height="240" fill="url(#cra-sky)" />
      <rect width="480" height="240" fill="url(#cra-grid)" />
      <ellipse cx="388" cy="98" rx="164" ry="136" fill="url(#cra-glow)" />
      <path d={`${CRASH_CURVE}L408 228L14 228Z`} fill="url(#cra-fill)" mask="url(#cra-mask)" />
      <path d={CRASH_CURVE} fill="none" stroke="url(#cra-line)" strokeWidth="5" strokeLinecap="round" />
      <g stroke="#ff5c5c" strokeOpacity="0.22" strokeDasharray="5 9">
        <path d="M20 88H460" />
        <path d="M20 154H460" />
      </g>
      <g transform="translate(408 84)">
        <circle r="19" fill="#ff5c5c" fillOpacity="0.22" />
        <circle r="9" fill="#ffd9a3" />
        <circle r="4" fill="#ffffff" />
        <g stroke="#ffb08a" strokeOpacity="0.6" strokeLinecap="round">
          <path d="M0-28V-20M0 20V28M-28 0H-20M20 0H28M-20-20L-14-14M14 14L20 20" />
        </g>
      </g>
      <Sparks color="#ff9a7a" />
    </>
  )
}

const SCENES: Record<BannerVariant, () => ReactElement> = {
  welcome: WelcomeScene,
  vip: VipScene,
  fairness: FairnessScene,
  crash: CrashScene,
}

function Svg({ className, children }: { className?: string; children: ReactNode }): ReactElement {
  return (
    <svg
      viewBox="0 0 480 240"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      focusable="false"
      className={cn('block h-full w-full', className)}
    >
      {children}
    </svg>
  )
}

export function BannerArt({
  variant,
  className,
}: {
  variant: BannerVariant
  className?: string
}): ReactElement {
  const Scene = SCENES[variant]
  return (
    <Svg className={className}>
      <Scene />
    </Svg>
  )
}
