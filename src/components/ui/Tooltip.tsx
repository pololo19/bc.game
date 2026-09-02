'use client'

import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

type Side = 'right' | 'top'

interface Props {
  label: string
  side?: Side
  disabled?: boolean
  children: ReactNode
}

/** Distance in px between the trigger's edge and the tooltip pill. */
const GAP = 8

/**
 * Hover/focus label for icon-only triggers — chiefly the collapsed sidebar rail.
 *
 * The rail lives inside `overflow-y-auto`, which clips any absolutely positioned
 * child, so the pill is instead rendered into `document.body` through a portal and
 * placed with `position: fixed` from a rect measured in the event handler. That way
 * no ancestor's overflow, transform or stacking context can crop it.
 *
 * All browser reads (getBoundingClientRect, innerHeight, document) happen in event
 * handlers or effects — never during render — so SSR and the first client render
 * agree and hydration stays clean.
 */
export function Tooltip({ label, side = 'right', disabled = false, children }: Props): ReactElement {
  const wrapRef = useRef<HTMLSpanElement>(null)
  // A non-null position doubles as "open": one piece of state, no drift between the two.
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null)
  // `document` does not exist while server-rendering, so the portal waits for mount.
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const hide = useCallback(() => setCoords(null), [])

  const show = useCallback(() => {
    const wrap = wrapRef.current
    if (!wrap) return
    // The wrapper is `display: contents` so it never disturbs the trigger's layout;
    // that also means it owns no box, hence measuring the real element inside it.
    const trigger = wrap.firstElementChild ?? wrap
    const rect = trigger.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) return

    if (side === 'top') {
      setCoords({ top: rect.top - GAP, left: rect.left + rect.width / 2 })
      return
    }
    // Keep rail items near the viewport edge from anchoring the pill off-screen.
    const centre = Math.min(
      Math.max(rect.top + rect.height / 2, GAP * 2),
      window.innerHeight - GAP * 2,
    )
    setCoords({ top: centre, left: rect.right + GAP })
  }, [side])

  // A fixed pill cannot follow the trigger, so retire it whenever the anchor moves.
  useEffect(() => {
    if (!coords) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCoords(null)
    }
    // Capture phase: scrolling *inside* the sidebar rail never bubbles to window.
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
      document.removeEventListener('keydown', onKey)
    }
  }, [coords, hide])

  // Expanding the sidebar flips `disabled` on mid-hover; drop any open pill with it.
  useEffect(() => {
    if (disabled) setCoords(null)
  }, [disabled])

  // Hooks all run above, so this early return keeps the hook order stable.
  if (disabled) return <>{children}</>

  return (
    <>
      <span
        ref={wrapRef}
        className="contents"
        onPointerEnter={show}
        onPointerLeave={hide}
        // Tapping or clicking through (e.g. a nav link) should not leave a pill behind.
        onPointerDown={hide}
        onFocus={show}
        onBlur={hide}
      >
        {children}
      </span>

      {mounted && coords
        ? createPortal(
            <span
              // Decorative: the trigger already carries this text as its accessible name.
              aria-hidden="true"
              style={{ top: coords.top, left: coords.left }}
              className={cn(
                'pointer-events-none fixed z-[60] rounded-lg border border-line bg-elevated',
                'px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-ink shadow-lg',
                side === 'top' ? '-translate-x-1/2 -translate-y-full' : '-translate-y-1/2',
              )}
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </>
  )
}
