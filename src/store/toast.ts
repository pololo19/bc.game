'use client'

import { create } from 'zustand'

export type ToastTone = 'info' | 'success' | 'error'

export interface Toast {
  id: number
  message: string
  tone: ToastTone
  /** Auto-dismiss lifetime in ms — drives the progress bar. */
  duration: number
  createdAt: number
}

interface ToastState {
  toasts: Toast[]
  push: (message: string, tone?: ToastTone) => void
  dismiss: (id: number) => void
}

const MAX_STACK = 3

const DURATION: Record<ToastTone, number> = {
  error: 5_000,
  success: 3_600,
  info: 3_200,
}

let nextId = 1

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (message, tone = 'info') => {
    const trimmed = message.trim()
    if (!trimmed) return

    const id = nextId++
    const duration = DURATION[tone]
    const toast: Toast = { id, message: trimmed, tone, duration, createdAt: Date.now() }

    // Newest on top; drop the oldest when the stack is full.
    const next = [toast, ...get().toasts.filter((t) => t.message !== trimmed || t.tone !== tone)].slice(
      0,
      MAX_STACK,
    )
    set({ toasts: next })
    setTimeout(() => get().dismiss(id), duration)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = {
  info: (m: string) => useToasts.getState().push(m, 'info'),
  success: (m: string) => useToasts.getState().push(m, 'success'),
  error: (m: string) => useToasts.getState().push(m, 'error'),
}
