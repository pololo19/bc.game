'use client'

import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Shuffle, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  /**
   * Pool and pick count come from the API response, never from a local copy —
   * `lottery-engine` is server-only, so importing its constants into a client
   * component would break the build, and a hand-copied 35/5 could silently
   * drift from the engine.
   */
  poolSize: number
  pickCount: number
  selected: number[]
  onChange: (numbers: number[]) => void
  /** Sales are closed while a draw is being made. */
  disabled?: boolean
}

/** 35 numbers land as a clean 5 x 7 block, and arrow-key nav assumes this width. */
const COLUMNS = 7

export function NumberPicker({ poolSize, pickCount, selected, onChange, disabled = false }: Props) {
  const [notice, setNotice] = useState<string | null>(null)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  // The "already full" message retires itself so it never sits there stale.
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 5000)
    return () => clearTimeout(id)
  }, [notice])

  const numbers = Array.from({ length: poolSize }, (_, i) => i + 1)
  const full = selected.length >= pickCount

  function toggle(value: number) {
    if (disabled) return
    if (selected.includes(value)) {
      setNotice(null)
      onChange(selected.filter((n) => n !== value))
      return
    }
    if (full) {
      // Refusing silently is the thing players complain about — say why.
      setNotice(`A ticket is exactly ${pickCount} numbers. Deselect one before adding ${value}.`)
      return
    }
    setNotice(null)
    onChange([...selected, value].sort((a, b) => a - b))
  }

  function quickPick() {
    if (disabled) return
    // Math.random() is fine HERE because this runs in a click handler, not during
    // render: the server never executes it, so there is no markup for the client
    // to disagree with and no hydration mismatch. (The draw itself is not random
    // on the client at all — it comes from the seed committed server-side.)
    const pool = numbers.slice()
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      const swap = pool[i]
      pool[i] = pool[j]
      pool[j] = swap
    }
    setNotice(null)
    onChange(pool.slice(0, pickCount).sort((a, b) => a - b))
  }

  function clear() {
    if (disabled) return
    setNotice(null)
    onChange([])
  }

  /** Roving arrow-key movement, so the grid is not 35 tab stops to cross. */
  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = Number((event.target as HTMLElement).dataset.index)
    if (!Number.isInteger(index)) return

    let next = index
    if (event.key === 'ArrowRight') next = index + 1
    else if (event.key === 'ArrowLeft') next = index - 1
    else if (event.key === 'ArrowDown') next = index + COLUMNS
    else if (event.key === 'ArrowUp') next = index - COLUMNS
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = poolSize - 1
    else return

    if (next < 0 || next >= poolSize) return
    event.preventDefault()
    buttons.current[next]?.focus()
  }

  return (
    <div className="panel p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Pick your numbers</h2>
          <p className="tabular mt-0.5 text-xs text-muted">
            <span className={cn(full ? 'text-brand' : 'text-ink')}>{selected.length}</span>
            {` of ${pickCount} chosen · 1 to ${poolSize}`}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={quickPick}
            disabled={disabled}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-muted transition-colors hover:border-brand/50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Shuffle className="size-3.5" aria-hidden />
            Quick pick
          </button>
          <button
            type="button"
            onClick={clear}
            disabled={disabled || selected.length === 0}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-muted transition-colors hover:border-danger/50 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50"
          >
            <X className="size-3.5" aria-hidden />
            Clear
          </button>
        </div>
      </div>

      <div
        role="group"
        aria-label={`Pick ${pickCount} numbers from 1 to ${poolSize}`}
        onKeyDown={handleKeyDown}
        className="grid grid-cols-7 gap-1.5 sm:gap-2"
      >
        {numbers.map((value, index) => {
          const picked = selected.includes(value)
          return (
            <button
              key={value}
              type="button"
              data-index={index}
              ref={(el) => {
                buttons.current[index] = el
              }}
              aria-pressed={picked}
              aria-label={`Number ${value}`}
              disabled={disabled}
              onClick={() => toggle(value)}
              className={cn(
                'tabular flex aspect-square items-center justify-center rounded-full border text-sm font-bold transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                picked
                  ? 'border-brand bg-brand text-white'
                  : 'border-line bg-surface text-muted hover:border-brand/50 hover:text-ink',
                disabled && 'cursor-not-allowed opacity-50 hover:border-line hover:text-muted',
              )}
            >
              {value}
            </button>
          )
        })}
      </div>

      {/* Reserved line: the message appears without shoving the grid around. */}
      <p aria-live="polite" className="mt-3 min-h-4 text-xs text-danger">
        {notice}
      </p>
    </div>
  )
}
