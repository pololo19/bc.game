import type { Metadata, Viewport } from 'next'
import { AppShell } from '@/components/layout/AppShell'
import './globals.css'

/**
 * Runs before first paint so a light-mode reload never flashes the dark palette.
 * Kept deliberately tiny and total: any failure (blocked storage, junk value)
 * lands on 'dark', which is what :root already renders as.
 */
const NO_FLASH_THEME = `try{var d=document.documentElement;d.dataset.theme=localStorage.getItem('bc:theme')==='light'?'light':'dark'}catch(e){document.documentElement.dataset.theme='dark'}`

export const metadata: Metadata = {
  title: {
    default: 'Lucky — Crypto Casino',
    template: '%s · Lucky',
  },
  description:
    'Provably fair crypto casino originals: Dice, Limbo, Mines, Plinko, Wheel and multiplayer Crash.',
}

export const viewport: Viewport = {
  themeColor: '#0a0c12',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // suppressHydrationWarning: the script above stamps data-theme onto <html>
  // before React hydrates, and that attribute is not in the server markup.
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_THEME }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
