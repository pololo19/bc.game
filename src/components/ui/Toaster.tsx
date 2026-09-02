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
      className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-[min(92vw,26rem)] -translate-x-1/2 flex-col gap-2"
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
