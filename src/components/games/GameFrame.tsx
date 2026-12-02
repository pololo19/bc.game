'use client'

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  board: ReactNode
  controls: ReactNode
  /** Rendered top-right of the board — the recent-results strip. */
  history?: ReactNode
  className?: string
  /** Optional override for the play-stage background. */
  stageClassName?: string
  /** Edge-to-edge board (no stage padding) — for full-bleed art stages. */
  fillStage?: boolean
}

const STAGE_BG =
  'bg-[radial-gradient(circle_at_50%_42%,#2a4468_0%,#17304c_46%,#0d1b2e_100%)]'

/**
 * Every original shares this shape: a board on one side, the bet panel on the
 * other. Controls sit first on mobile so the bet button is reachable by thumb.
 */
export function GameFrame({
  board,
  controls,
  history,
  className,
  stageClassName,
  fillStage = false,
}: Props) {
  return (
    <div className={cn('flex flex-col-reverse gap-4 lg:flex-row', className)}>
      {controls}
      <div
        className={cn(
          'relative flex min-h-[26rem] min-w-0 flex-1 flex-col overflow-hidden rounded-xl',
          STAGE_BG,
          stageClassName,
        )}
      >
        {history && (
          <div
            className={cn(
              'flex justify-end gap-1.5 overflow-x-auto px-4 pt-4',
              fillStage && 'absolute inset-x-0 top-0 z-10',
            )}
          >
            {history}
          </div>
        )}
        <div
          className={cn(
            'flex flex-1 items-center justify-center',
            fillStage ? 'relative min-h-0 p-0' : 'p-4 sm:p-6',
          )}
        >
          {board}
        </div>
      </div>
    </div>
  )
}

export function HistoryChip({ value, won }: { value: string; won: boolean }) {
  return (
    <span
      className={cn(
        'tabular animate-pop shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
        won ? 'bg-[#00BAE6]/20 text-[#7CE6FF]' : 'bg-white/10 text-[#98A7B5]',
      )}
    >
      {value}
    </span>
  )
}
