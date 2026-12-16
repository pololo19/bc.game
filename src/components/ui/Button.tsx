'use client'

import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'gold'
type Size = 'sm' | 'md' | 'lg' | 'xl'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
}

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-brand text-[#06110a] font-bold shadow-[0_8px_22px_-10px_rgba(36,238,137,0.55)] hover:brightness-105 active:brightness-95 disabled:bg-brand/40 disabled:text-[#06110a]/50 disabled:shadow-none',
  secondary: 'bg-elevated text-ink font-bold border border-line/60 hover:brightness-110',
  ghost: 'bg-transparent text-muted hover:bg-elevated hover:text-ink',
  danger: 'bg-danger text-white font-semibold hover:bg-danger/90',
  gold: 'bg-gold text-black font-bold hover:bg-gold/90',
}

const SIZES: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg',
  md: 'h-10 px-4 text-sm rounded-lg',
  lg: 'h-12 px-5 text-sm rounded-lg',
  xl: 'h-12 px-6 text-sm rounded-lg',
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'primary', size = 'md', loading, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 transition-colors select-none',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        'disabled:cursor-not-allowed disabled:opacity-70',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {loading && (
        <span
          aria-hidden
          className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  )
})
