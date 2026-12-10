'use client'

import { create } from 'zustand'
import { DEFAULT_CURRENCY, fromMinor, isCurrency, toMinor } from '@/lib/currencies'
import type { VipTier } from '@/lib/vip'

export interface SessionUser {
  id: string
  username: string
  email: string
  avatar: string | null
  createdAt: string
  wagered: string
  vip: { tier: VipTier; next: VipTier | null; progress: number }
}

interface SessionState {
  user: SessionUser | null
  balances: Record<string, string>
  balanceHolds: Record<number, { currency: string; amount: bigint }>
  currency: string
  loading: boolean
  authOpen: boolean
  authMode: 'login' | 'register'
  profileOpen: boolean
  spinOpen: boolean
  depositOpen: boolean
  depositContext: 'deposit' | 'login' | 'register'
  withdrawOpen: boolean

  refresh: () => Promise<void>
  setCurrency: (code: string) => void
  setBalance: (code: string, amount: string) => void
  openAuth: (mode?: 'login' | 'register') => void
  closeAuth: () => void
  openProfile: () => void
  closeProfile: () => void
  openSpin: () => void
  closeSpin: () => void
  openDeposit: (context?: SessionState['depositContext']) => void
  closeDeposit: () => void
  openWithdraw: () => void
  closeWithdraw: () => void
  logout: () => Promise<void>
}

const CURRENCY_KEY = 'bc:currency'
let refreshSequence = 0
let nextBalanceHold = 0
const balanceVersions: Record<string, number> = {}

export const useSession = create<SessionState>((set, get) => ({
  user: null,
  balances: {},
  balanceHolds: {},
  currency: DEFAULT_CURRENCY,
  loading: true,
  authOpen: false,
  authMode: 'login',
  profileOpen: false,
  spinOpen: false,
  depositOpen: false,
  depositContext: 'deposit',
  withdrawOpen: false,

  refresh: async () => {
    const sequence = ++refreshSequence
    const versions = { ...balanceVersions }
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' })
      if (!res.ok) throw new Error('Session service unavailable')
      const data = await res.json()
      if (sequence !== refreshSequence) return
      const balances: Record<string, string> = { ...(data.balances ?? {}) }
      // Preserve transaction responses received after this refresh began.
      if (data.user) {
        for (const [code, amount] of Object.entries(get().balances)) {
          if ((balanceVersions[code] ?? 0) !== (versions[code] ?? 0)) balances[code] = amount
        }
      }
      const sameUser = data.user?.id === get().user?.id
      set({ user: data.user, balances, loading: false, ...(sameUser ? {} : { balanceHolds: {} }) })
    } catch {
      if (sequence === refreshSequence) set({ loading: false })
    }
  },

  setCurrency: (code) => {
    if (!isCurrency(code)) return
    set({ currency: code })
    try {
      localStorage.setItem(CURRENCY_KEY, code)
    } catch {
      // Private mode / blocked storage — the choice just won't persist.
    }
  },

  // Games call this after a bet so the header updates without a round-trip.
  setBalance: (code, amount) => {
    balanceVersions[code] = (balanceVersions[code] ?? 0) + 1
    set({ balances: { ...get().balances, [code]: amount } })
  },

  openAuth: (mode = 'login') =>
    set({
      authOpen: true,
      authMode: mode,
      profileOpen: false,
      spinOpen: false,
      depositOpen: false,
      withdrawOpen: false,
    }),
  closeAuth: () => set({ authOpen: false }),
  openProfile: () =>
    set({ profileOpen: true, authOpen: false, spinOpen: false, depositOpen: false, withdrawOpen: false }),
  closeProfile: () => set({ profileOpen: false }),
  openSpin: () =>
    set({ spinOpen: true, authOpen: false, profileOpen: false, depositOpen: false, withdrawOpen: false }),
  closeSpin: () => set({ spinOpen: false }),
  openDeposit: (context = 'deposit') =>
    set({
      depositOpen: true,
      depositContext: context,
      authOpen: false,
      profileOpen: false,
      spinOpen: false,
      withdrawOpen: false,
    }),
  closeDeposit: () => set({ depositOpen: false }),
  openWithdraw: () =>
    set({ withdrawOpen: true, authOpen: false, profileOpen: false, spinOpen: false, depositOpen: false }),
  closeWithdraw: () => set({ withdrawOpen: false }),

  logout: async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    refreshSequence += 1
    set({
      user: null,
      balances: {},
      balanceHolds: {},
      profileOpen: false,
      spinOpen: false,
      depositOpen: false,
      withdrawOpen: false,
    })
  },
}))

export function displayedBalance(session: SessionState, currency: string) {
  let amount = toMinor(session.balances[currency] ?? '0')
  for (const hold of Object.values(session.balanceHolds)) {
    if (hold.currency === currency) amount -= hold.amount
  }
  return fromMinor(amount < 0n ? 0n : amount, currency)
}

export function holdWager(currency: string, wager: string) {
  let amount: bigint
  try {
    amount = toMinor(wager)
  } catch {
    return () => {}
  }
  if (amount <= 0n || !useSession.getState().user) return () => {}

  const id = ++nextBalanceHold
  useSession.setState((state) => ({
    balanceHolds: { ...state.balanceHolds, [id]: { currency, amount } },
  }))

  // Keep presentation holds separate from the server balance used for spending checks.
  return (balance?: string, payout?: string, revealMs = 0) => {
    const hiddenPayout = payout && revealMs > 0 ? toMinor(payout) : 0n
    const release = () => useSession.setState((state) => {
      if (!state.balanceHolds[id]) return state
      const balanceHolds = { ...state.balanceHolds }
      delete balanceHolds[id]
      return { balanceHolds }
    })

    useSession.setState((state) => {
      if (!state.balanceHolds[id]) return state
      const balanceHolds = { ...state.balanceHolds }
      if (hiddenPayout > 0n) balanceHolds[id] = { currency, amount: hiddenPayout }
      else delete balanceHolds[id]
      if (balance === undefined) return { balanceHolds }
      balanceVersions[currency] = (balanceVersions[currency] ?? 0) + 1
      return { balanceHolds, balances: { ...state.balances, [currency]: balance } }
    })
    if (hiddenPayout > 0n) window.setTimeout(release, revealMs)
  }
}

export function restoreCurrency() {
  try {
    const saved = localStorage.getItem(CURRENCY_KEY)
    if (saved && isCurrency(saved)) useSession.setState({ currency: saved })
  } catch {
    /* ignore */
  }
}
