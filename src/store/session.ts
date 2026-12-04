'use client'

import { create } from 'zustand'
import { DEFAULT_CURRENCY, isCurrency } from '@/lib/currencies'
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
const balanceVersions: Record<string, number> = {}

export const useSession = create<SessionState>((set, get) => ({
  user: null,
  balances: {},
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
      set({ user: data.user, balances, loading: false })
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
      profileOpen: false,
      spinOpen: false,
      depositOpen: false,
      withdrawOpen: false,
    })
  },
}))

export function restoreCurrency() {
  try {
    const saved = localStorage.getItem(CURRENCY_KEY)
    if (saved && isCurrency(saved)) useSession.setState({ currency: saved })
  } catch {
    /* ignore */
  }
}
