'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  board: ReactNode
  controls: ReactNode
  /** Rendered top-right of the board — the recent-results strip. */
  history?: ReactNode
  className?: string
}

/**
 * Every original shares this shape: a board on one side, the bet panel on the
 * other. Controls sit first on mobile so the bet button is reachable by thumb.
 */
export function GameFrame({ board, controls, history, className }: Props) {
  return (
    <div className={cn('flex flex-col-reverse gap-4 lg:flex-row', className)}>
      {controls}
      <div className="panel relative flex min-h-[26rem] min-w-0 flex-1 flex-col overflow-hidden">
        {history && (
          <div className="flex justify-end gap-1.5 overflow-x-auto px-4 pt-4">{history}</div>
        )}
        <div className="flex flex-1 items-center justify-center p-4 sm:p-6">{board}</div>
      </div>
    </div>
  )
}

export function HistoryChip({ value, won }: { value: string; won: boolean }) {
  return (
    <span
      className={cn(
        'tabular animate-pop shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
        won ? 'bg-brand/15 text-brand' : 'bg-elevated text-faint',
      )}
    >
      {value}
    </span>
  )
}
