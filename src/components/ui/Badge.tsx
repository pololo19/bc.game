import type { ReactElement, ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Tone = 'brand' | 'gold' | 'info' | 'danger' | 'neutral'

interface Props {
  children: ReactNode
  tone?: Tone
  className?: string
}

/** Tint at 15% so the pill reads as a wash behind fully saturated label text. */
const TONES: Record<Tone, string> = {
  brand: 'bg-brand/15 text-brand',
  gold: 'bg-gold/15 text-gold',
  info: 'bg-info/15 text-info',
  danger: 'bg-danger/15 text-danger',
  neutral: 'bg-muted/15 text-muted',
}

/** Small status pill: "HOT", "NEW", "2.5x", VIP tiers. Server-safe — no client hooks. */
export function Badge({ children, tone = 'brand', className }: Props): ReactElement {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-1.5 py-0.5',
        'text-[10px] leading-none font-bold tracking-wide uppercase',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
