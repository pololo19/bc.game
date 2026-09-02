'use client'

import { useEffect, useRef } from 'react'
import { Moon, Sun, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { restoreTheme, useTheme, type Theme } from '@/store/theme'

const OPTIONS: ReadonlyArray<{ value: Theme; label: string; icon: LucideIcon }> = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
]

const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']

export function ThemeToggle({ collapsed }: { collapsed?: boolean }): React.ReactElement {
  const theme = useTheme((s) => s.theme)
  const setTheme = useTheme((s) => s.setTheme)
  const toggle = useTheme((s) => s.toggle)
  const buttons = useRef<Partial<Record<Theme, HTMLButtonElement | null>>>({})

  /**
   * The store starts 'dark' so the server HTML and the first client render match;
   * the <head> script has already painted the real theme, and this reconciles the
   * store with it after hydration. Same shape as restoreCurrency() in AppShell.
   */
  useEffect(() => {
    restoreTheme()
  }, [])

  const other: Theme = theme === 'dark' ? 'light' : 'dark'

  if (collapsed) {
    // The rail shows where you're going, not where you are.
    const Icon = other === 'light' ? Sun : Moon
    const label = `Switch to ${other} theme`
    return (
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        className={cn(
          'grid size-8 shrink-0 place-items-center rounded-lg border border-line text-faint transition-colors',
          'hover:bg-elevated hover:text-ink',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        )}
      >
        <Icon className="size-4" />
      </button>
    )
  }

  // Two options only, so any arrow key just flips to the other one and follows focus.
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!ARROWS.includes(event.key)) return
    event.preventDefault()
    setTheme(other)
    buttons.current[other]?.focus()
  }

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      onKeyDown={onKeyDown}
      className="flex w-full gap-1 rounded-lg border border-line-soft bg-surface p-1"
    >
      {OPTIONS.map((option) => {
        const active = theme === option.value
        return (
          <button
            key={option.value}
            ref={(node) => {
              buttons.current[option.value] = node
            }}
            type="button"
            role="radio"
            aria-checked={active}
            // Roving tabindex: the group is a single stop, arrows move within it.
            tabIndex={active ? 0 : -1}
            onClick={() => setTheme(option.value)}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
              active
                ? 'bg-elevated text-ink shadow-sm'
                : 'text-muted hover:text-ink',
            )}
          >
            <option.icon className="size-3.5 shrink-0" aria-hidden />
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
