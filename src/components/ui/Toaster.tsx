'use client'

import { CheckCircle2, Info, XCircle } from 'lucide-react'
import { useToasts } from '@/store/toast'
import { cn } from '@/lib/utils'

const ICONS = {
  info: Info,
  success: CheckCircle2,
  error: XCircle,
}

const TONES = {
  info: 'border-line text-ink',
  success: 'border-brand/40 text-brand',
  error: 'border-danger/40 text-danger',
}

export function Toaster() {
  const { toasts, dismiss } = useToasts()

  return (
    <div
      aria-live="polite"
      /*
       * Top-right, clear of the sticky header rather than tucked right under
       * it: `--spacing-header` (globals.css) is the same token the header,
       * sidebar and chat panel size themselves against, so this drops one
       * `1rem` gap below the bar however tall it is, instead of a number that
       * would drift out of sync with it.
       */
      className="pointer-events-none fixed top-[calc(var(--spacing-header)+1rem)] right-4 z-[60] flex w-[min(92vw,26rem)] flex-col gap-2"
    >
      {toasts.map((t) => {
        const Icon = ICONS[t.tone]
        return (
          <button
            key={t.id}
            onClick={() => dismiss(t.id)}
            className={cn(
              'animate-rise pointer-events-auto flex items-center gap-2.5 rounded-xl border bg-panel/95 px-4 py-3 text-left text-sm shadow-xl backdrop-blur',
              TONES[t.tone],
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="text-ink">{t.message}</span>
          </button>
        )
      })}
    </div>
  )
}
