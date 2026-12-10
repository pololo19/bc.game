'use client'

import { AlertTriangle, Check, Info, Trophy, X } from 'lucide-react'
import { useToasts, type Toast, type ToastTone } from '@/store/toast'
import { cn } from '@/lib/utils'

const TITLES: Record<ToastTone, string> = {
  success: 'Success',
  error: 'Something went wrong',
  info: 'Notice',
  win: 'Big Win',
}

const ICONS: Record<ToastTone, typeof Check> = {
  success: Check,
  error: AlertTriangle,
  info: Info,
  win: Trophy,
}

/**
 * Bonanza toast stack — top-right corner. Glass card + tone glow + timed bar.
 */
export function Toaster() {
  const { toasts, dismiss } = useToasts()

  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className={cn(
        'pointer-events-none fixed z-[80] flex w-[min(92vw,20rem)] flex-col items-stretch gap-2.5',
        'top-[calc(var(--spacing-header)+0.65rem)] right-3 sm:right-4',
      )}
    >
      {toasts.map((t) => (
        <ToastCard key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
      ))}
    </div>
  )
}

function ToastCard({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const Icon = ICONS[toast.tone]

  return (
    <div
      role="status"
      className={cn(
        'bz-toast pointer-events-auto relative w-full overflow-hidden opacity-100',
        'rounded-2xl border backdrop-blur-xl',
        'shadow-[0_18px_50px_-18px_rgba(0,0,0,0.75)]',
        toneShell(toast.tone),
      )}
    >
      {/* Soft tone wash */}
      <div
        aria-hidden
        className={cn('pointer-events-none absolute inset-0 opacity-90', toneWash(toast.tone))}
      />

      <div className="relative flex items-start gap-3 px-3.5 py-3.5">
        {toast.tone === 'win' ? (
          <img
            src="/img/cup.png"
            alt="Big Win"
            draggable={false}
            className="size-11 shrink-0 object-contain drop-shadow-[0_4px_14px_rgba(246,201,69,0.5)]"
          />
        ) : (
          <span
            className={cn(
              'mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl',
              'ring-1 ring-inset',
              toneIcon(toast.tone),
            )}
          >
            <Icon className="size-4" strokeWidth={2.4} />
          </span>
        )}

        <div className="min-w-0 flex-1 pt-0.5">
          <p className={cn('text-[11px] font-bold tracking-[0.08em] uppercase', toneTitle(toast.tone))}>
            {TITLES[toast.tone]}
          </p>
          <p className="mt-0.5 whitespace-pre-line text-[13px] leading-snug font-medium text-ink/95">{toast.message}</p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-lg',
            'text-faint transition-colors hover:bg-white/8 hover:text-ink',
            'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand',
          )}
        >
          <X className="size-3.5" strokeWidth={2.5} />
        </button>
      </div>

      {/* Timed dismiss rail */}
      <div className="relative h-[3px] bg-black/25">
        <span
          className={cn('bz-toast-progress absolute inset-y-0 left-0 block', toneRail(toast.tone))}
          style={{ animationDuration: `${toast.duration}ms` }}
        />
      </div>
    </div>
  )
}

function toneShell(tone: ToastTone) {
  switch (tone) {
    case 'success':
      return 'border-brand/35 bg-panel/95'
    case 'error':
      return 'border-danger/40 bg-panel/95'
    case 'win':
      return 'border-amber-300/45 bg-panel/95'
    default:
      return 'border-info/35 bg-panel/95'
  }
}

function toneWash(tone: ToastTone) {
  switch (tone) {
    case 'success':
      return 'bg-[radial-gradient(120%_90%_at_0%_0%,rgba(0,186,230,0.22),transparent_55%)]'
    case 'error':
      return 'bg-[radial-gradient(120%_90%_at_0%_0%,rgba(255,92,92,0.26),transparent_55%)]'
    case 'win':
      return 'bg-[radial-gradient(120%_90%_at_0%_0%,rgba(251,191,36,0.28),transparent_55%)]'
    default:
      return 'bg-[radial-gradient(120%_90%_at_0%_0%,rgba(91,140,255,0.22),transparent_55%)]'
  }
}

function toneRail(tone: ToastTone) {
  switch (tone) {
    case 'success':
      return 'bg-brand'
    case 'error':
      return 'bg-danger'
    case 'win':
      return 'bg-amber-300'
    default:
      return 'bg-info'
  }
}

function toneIcon(tone: ToastTone) {
  switch (tone) {
    case 'success':
      return 'bg-brand/18 text-brand ring-brand/35 shadow-[0_0_20px_-4px_rgba(0,186,230,0.7)]'
    case 'error':
      return 'bg-danger/18 text-danger ring-danger/40 shadow-[0_0_20px_-4px_rgba(255,92,92,0.7)]'
    case 'win':
      return 'bg-amber-300/20 text-amber-200 ring-amber-300/40 shadow-[0_0_22px_-4px_rgba(251,191,36,0.75)]'
    default:
      return 'bg-info/18 text-info ring-info/35 shadow-[0_0_20px_-4px_rgba(91,140,255,0.65)]'
  }
}

function toneTitle(tone: ToastTone) {
  switch (tone) {
    case 'success':
      return 'text-brand'
    case 'error':
      return 'text-danger'
    case 'win':
      return 'text-amber-200'
    default:
      return 'text-info'
  }
}
