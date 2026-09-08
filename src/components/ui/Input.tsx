'use client'

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> {
  label?: string
  hint?: string
  error?: string | null
  prefix?: ReactNode
  suffix?: ReactNode
}

export const Input = forwardRef<HTMLInputElement, Props>(function Input(
  { label, hint, error, prefix, suffix, className, id, ...rest },
  ref,
) {
  const inputId = id ?? rest.name
  return (
    <label className="block" htmlFor={inputId}>
      {label && (
        <span className="mb-1.5 flex items-center justify-between text-xs font-medium text-muted">
          {label}
          {hint && <span className="text-faint">{hint}</span>}
        </span>
      )}
      <span
        className={cn(
          'flex items-center gap-2 rounded-lg border bg-canvas px-3 transition-colors',
          'focus-within:border-brand/60',
          error ? 'border-danger/60' : 'border-line',
          className,
        )}
      >
        {prefix && <span className="shrink-0 text-faint">{prefix}</span>}
        <input
          ref={ref}
          id={inputId}
          className="tabular no-spin h-10 w-full min-w-0 bg-transparent text-sm font-semibold text-ink outline-none placeholder:text-faint"
          {...rest}
        />
        {suffix && <span className="shrink-0">{suffix}</span>}
      </span>
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  )
})
