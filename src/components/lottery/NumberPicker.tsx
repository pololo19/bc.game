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
    <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-b from-[#0e2544] to-[#0a1a31] p-4 shadow-[0_12px_36px_rgba(0,0,0,0.3)] sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/5 pb-3.5">
        <div>
          <h2 className="text-base font-bold text-white">Select Your Water Drops</h2>
          <div className="mt-1.5 flex items-center gap-2">
            <div className="flex items-center gap-1" aria-hidden>
              {Array.from({ length: pickCount }, (_, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'h-1.5 w-5 rounded-full transition-all duration-200',
                    idx < selected.length
                      ? 'bg-gradient-to-r from-[#00bae6] to-[#0dfde4] shadow-[0_0_8px_rgba(13,253,228,0.55)]'
                      : 'bg-white/10',
                  )}
                />
              ))}
            </div>
            <p className="tabular text-xs font-medium text-[#98A7B5]">
              <span className={cn('font-bold', full ? 'text-[#0dfde4]' : 'text-white')}>
                {selected.length}
              </span>
              {` / ${pickCount} chosen · 1–${poolSize}`}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={quickPick}
            disabled={disabled}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#00bae6]/40 bg-[#00bae6]/15 px-3.5 text-xs font-bold text-[#7ce6ff] transition-all hover:bg-[#00bae6]/25 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Shuffle className="size-3.5" aria-hidden />
            Quick pick
          </button>
          <button
            type="button"
            onClick={clear}
            disabled={disabled || selected.length === 0}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/10 bg-[#0b182b] px-3.5 text-xs font-semibold text-[#98A7B5] transition-colors hover:border-danger/50 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40"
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
        className="mx-auto grid max-w-[540px] grid-cols-7 gap-3 py-2 sm:gap-4"
      >
        {numbers.map((value, index) => {
          const picked = selected.includes(value)
          return (
            <div key={value} className="flex items-center justify-center pt-1.5">
              <button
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
                  'group relative flex aspect-square w-full max-w-[54px] -rotate-45 items-center justify-center rounded-b-full rounded-tl-full rounded-tr-none border transition-all duration-150',
                  'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand',
                  picked
                    ? 'scale-105 border-[#7ce6ff] bg-[radial-gradient(circle_at_30%_30%,#67e8f9_0%,#00bae6_48%,#0284c7_100%)] text-white shadow-[0_8px_20px_rgba(0,186,230,0.45),inset_0_2px_4px_rgba(255,255,255,0.55)]'
                    : 'border-white/10 bg-gradient-to-br from-[#1b2f4b] to-[#0f1d31] text-[#94a3b8] shadow-[inset_0_1px_2px_rgba(255,255,255,0.08)] hover:-translate-y-0.5 hover:border-[#00bae6]/60 hover:text-white',
                  disabled && 'cursor-not-allowed opacity-50 hover:translate-y-0 hover:border-white/10 hover:text-[#94a3b8]',
                )}
              >
                {/* Glossy water-drop highlight */}
                <span
                  aria-hidden
                  className={cn(
                    'pointer-events-none absolute bottom-[18%] left-[18%] size-[26%] rounded-full blur-[1px]',
                    picked ? 'bg-white/45' : 'bg-white/10 group-hover:bg-white/20',
                  )}
                />
                <span className="tabular relative rotate-45 text-sm font-extrabold tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]">
                  {value}
                </span>
              </button>
            </div>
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
