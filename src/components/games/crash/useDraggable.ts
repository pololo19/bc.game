'use client'

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'

/** A point in viewport pixels — the panel's drag position once it has one. */
interface DragPos {
  x: number
  y: number
}

const PANEL_MARGIN = 8

/**
 * Drag-by-header, the way a desktop window works: press anywhere on the
 * header, the panel tracks the pointer from wherever it was grabbed (not from
 * its top-left corner, which would snap the panel under the cursor on the
 * first pixel of movement), and it stays fully on screen at every size.
 *
 * Pointer Events rather than mouse-only: one code path covers mouse, touch and
 * pen, and `setPointerCapture` keeps the drag tracking even if the pointer
 * crosses over another element mid-gesture.
 *
 * `pos` starts `null` — "no drag has happened yet, let CSS centre it" — so the
 * panel does not need to know its own size before first paint just to pick an
 * opening position. The first pointerdown reads the CURRENT on-screen rect and
 * adopts it as explicit pixel coordinates, which is what makes that first grab
 * seamless rather than a jump to some computed default.
 */
export function useDraggable(panelRef: RefObject<HTMLElement | null>) {
  const [pos, setPos] = useState<DragPos | null>(null)
  const grab = useRef<{ dx: number; dy: number } | null>(null)

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0 || !event.isPrimary) return
      const rect = panelRef.current?.getBoundingClientRect()
      if (!rect) return
      grab.current = { dx: event.clientX - rect.left, dy: event.clientY - rect.top }
      setPos({ x: rect.left, y: rect.top })
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    [panelRef],
  )

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (!grab.current) return
      const rect = panelRef.current?.getBoundingClientRect()
      const width = rect?.width ?? 0
      const height = rect?.height ?? 0
      const maxX = Math.max(PANEL_MARGIN, window.innerWidth - width - PANEL_MARGIN)
      const maxY = Math.max(PANEL_MARGIN, window.innerHeight - height - PANEL_MARGIN)
      setPos({
        x: Math.min(Math.max(PANEL_MARGIN, event.clientX - grab.current.dx), maxX),
        y: Math.min(Math.max(PANEL_MARGIN, event.clientY - grab.current.dy), maxY),
      })
    },
    [panelRef],
  )

  const endDrag = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    grab.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }, [])

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    const clamp = () => setPos(current => {
      if (!current) return current
      const rect = panel.getBoundingClientRect()
      const x = Math.max(PANEL_MARGIN, Math.min(current.x, window.innerWidth - rect.width - PANEL_MARGIN))
      const y = Math.max(PANEL_MARGIN, Math.min(current.y, window.innerHeight - rect.height - PANEL_MARGIN))
      return x === current.x && y === current.y ? current : { x, y }
    })
    const observer = new ResizeObserver(clamp)
    observer.observe(panel)
    window.addEventListener('resize', clamp)
    return () => { observer.disconnect(); window.removeEventListener('resize', clamp) }
  }, [panelRef, pos !== null])

  return { pos, onPointerDown, onPointerMove, onPointerUp: endDrag, onPointerCancel: endDrag }
}

