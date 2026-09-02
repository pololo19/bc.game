'use client'

import { create } from 'zustand'

/**
 * Mirrors MAX_LEGS in src/lib/sports-engine.ts. That module imports 'server-only'
 * and cannot be pulled into a client bundle, so the number is restated here — as
 * a UX guard only. The route re-validates every slip, so the rule still lives on
 * the server; this just stops the button from posting a slip that cannot win.
 */
export const MAX_SLIP_LEGS = 12

export interface SlipLeg {
  selectionId: string
  eventId: string
  /** "Manchester v Leeds" — precomputed so the slip never needs the board again. */
  fixture: string
  league: string
  /** ISO string off the API. Never formatted during render — see EventList. */
  startsAt: string
  market: string
  marketKind: string
  label: string
  odds: number
}

/**
 * The trace of a swap, kept so the UI can SHOW that a leg was replaced rather
 * than letting it vanish. `seq` (not a timestamp) identifies each swap: it is
 * stable across renders and never touches the clock, so it can key an animation
 * without risking a hydration mismatch.
 */
export interface SwapNotice {
  seq: number
  eventId: string
  fixture: string
  from: string
  to: string
}

export type ToggleResult =
  | { action: 'added'; leg: SlipLeg }
  | { action: 'removed'; leg: SlipLeg }
  /** Same event, different outcome: `previous` came off to make room for `leg`. */
  | { action: 'replaced'; leg: SlipLeg; previous: SlipLeg }
  | { action: 'full'; leg: SlipLeg }

interface BetslipState {
  legs: SlipLeg[]
  /** Set by the most recent swap, cleared by `dismissSwap` or the next clear. */
  swap: SwapNotice | null

  toggle: (leg: SlipLeg) => ToggleResult
  remove: (selectionId: string) => void
  clear: () => void
  dismissSwap: () => void
  /** Drop legs whose selections have left the board. Returns what was removed. */
  prune: (liveSelectionIds: Iterable<string>) => SlipLeg[]
}

let swapSeq = 0

export const useBetslip = create<BetslipState>((set, get) => ({
  legs: [],
  swap: null,

  /**
   * Add, remove, or swap.
   *
   * Two outcomes of one match are not independent — the engine refuses to parlay
   * them — so backing a second outcome from an event already on the slip REPLACES
   * the first. The new leg takes the old one's position in the list rather than
   * being appended, so the eye stays where the change happened, and `swap` records
   * what went out so the slip can say so out loud.
   */
  toggle: (leg) => {
    const legs = get().legs

    if (legs.some((l) => l.selectionId === leg.selectionId)) {
      set({ legs: legs.filter((l) => l.selectionId !== leg.selectionId) })
      return { action: 'removed', leg }
    }

    const clash = legs.find((l) => l.eventId === leg.eventId)
    if (clash) {
      swapSeq += 1
      set({
        legs: legs.map((l) => (l.eventId === leg.eventId ? leg : l)),
        swap: {
          seq: swapSeq,
          eventId: leg.eventId,
          fixture: leg.fixture,
          from: `${clash.market} · ${clash.label}`,
          to: `${leg.market} · ${leg.label}`,
        },
      })
      return { action: 'replaced', leg, previous: clash }
    }

    if (legs.length >= MAX_SLIP_LEGS) return { action: 'full', leg }

    set({ legs: [...legs, leg] })
    return { action: 'added', leg }
  },

  remove: (selectionId) => {
    const { legs, swap } = get()
    const target = legs.find((l) => l.selectionId === selectionId)
    if (!target) return
    set({
      legs: legs.filter((l) => l.selectionId !== selectionId),
      // A swap notice about a leg that is no longer on the slip is just noise.
      swap: swap && swap.eventId === target.eventId ? null : swap,
    })
  },

  clear: () => set({ legs: [], swap: null }),

  dismissSwap: () => set({ swap: null }),

  prune: (liveSelectionIds) => {
    const live = new Set(liveSelectionIds)
    const legs = get().legs
    const dropped = legs.filter((l) => !live.has(l.selectionId))
    if (dropped.length === 0) return []
    set({ legs: legs.filter((l) => live.has(l.selectionId)) })
    return dropped
  },
}))

/** Product of every leg's price: 1 leg is a single, 2+ is an accumulator. */
export function combinedOdds(legs: SlipLeg[]): number {
  return legs.reduce((product, leg) => product * leg.odds, 1)
}
