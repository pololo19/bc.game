'use client'

import { cn } from '@/lib/utils'

interface Props<T extends string> {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  className?: string
  size?: 'sm' | 'md'
  /**
   * Names the control for screen readers. Worth passing whenever the switch is
   * not already sitting under a heading that explains it — a bare "Classic /
   * Trenball" pair says nothing about what it changes.
   */
  label?: string
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md',
  label,
}: Props<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('flex gap-1 rounded-lg bg-surface p-1', className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'flex-1 rounded-md font-semibold transition-colors',
            size === 'sm' ? 'h-7 px-2 text-xs' : 'h-9 px-3 text-sm',
            value === option.value
              ? 'bg-elevated text-ink shadow-sm'
              : 'text-muted hover:text-ink',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
