'use client'

import { create } from 'zustand'

export type Theme = 'dark' | 'light'

interface ThemeState {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggle: () => void
}

const THEME_KEY = 'bc:theme'

/**
 * The palette lives entirely in CSS (`html[data-theme]` overrides in
 * globals.css), so switching themes is one attribute write — no re-render of
 * the tree, no flash. Guarded for the server so a stray SSR call is a no-op.
 */
function applyTheme(theme: Theme) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = theme
  // Keeps mobile browser chrome in step with the page instead of the metadata default.
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f5f7fa' : '#0e172a')
}

function persistTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Private mode / blocked storage — the choice just won't survive a reload.
  }
}

// Starts 'dark' so server and first client render agree; restoreTheme() corrects
// it on mount, matching whatever the no-flash <head> script already painted.
export const useTheme = create<ThemeState>((set, get) => ({
  theme: 'dark',

  setTheme: (theme) => {
    if (get().theme !== theme) set({ theme })
    applyTheme(theme)
    persistTheme(theme)
  },

  toggle: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
}))

export function restoreTheme(): void {
  let saved: Theme = 'dark'
  try {
    saved = localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    /* ignore */
  }
  useTheme.setState({ theme: saved })
  applyTheme(saved)
}
