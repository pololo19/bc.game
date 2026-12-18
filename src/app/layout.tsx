import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import { AppShell } from '@/components/layout/AppShell'
import './globals.css'
import Script from 'next/script'

/**
 * The reference's typeface. Loaded through `next/font` so the files are
 * self-hosted and preloaded — no runtime request to Google, no swap flash — and
 * exposed as a variable that `--font-sans` in globals.css picks up, which is
 * what puts it in front of every `font-sans` surface in the app.
 *
 * The weights are the five the UI actually uses: 400 body, 500 labels,
 * 600 emphasis, 700 figures (balances, the crash counter) and 800 for the
 * history strip's multipliers, which the reference sets in extrabold.
 */
const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
})

/** The shell is the Bonanza dark palette. There is no light-mode switch. */
const NO_FLASH_THEME = `document.documentElement.dataset.theme='dark'`

/** Drop persisted WalletConnect sessions before lazy wallet scripts restore them. */
const WALLET_LOAD_DISCONNECT = `(function(){try{var re=/^(wc@2|@w3m|w3m-|WALLETCONNECT|walletconnect|@walletconnect|reown|@reown|wagmi\\.|rk-|rainbowkit)/i;var n=0;function sweep(s){var k=[],i;for(i=0;i<s.length;i++){var key=s.key(i);if(key&&re.test(key))k.push(key)}k.forEach(function(key){s.removeItem(key)});n+=k.length}sweep(localStorage);sweep(sessionStorage);['WALLET_CONNECT_V2_INDEXED_DB','WALLET_CONNECT_INDEXED_DB','WCV2_INDEXED_DB'].forEach(function(id){try{indexedDB.deleteDatabase(id)}catch(e){}});if(n)window.__bcWalletHadSession=true}catch(e){}})()`

export const metadata: Metadata = {
  applicationName: 'Bonenza',
  icons: { icon: '/bonenza-favicon.ico' },
  title: {
    default: 'Bonenza',
    template: '%s · Bonenza',
  },
  description:
    'Provably fair crypto casino originals: Dice, Limbo, Mines, Plinko, Wheel and multiplayer Crash.',
}

export const viewport: Viewport = {
  themeColor: '#0b0e11',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // suppressHydrationWarning: the script above stamps data-theme onto <html>
  // before React hydrates, and that attribute is not in the server markup.
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_THEME }} />
        <script dangerouslySetInnerHTML={{ __html: WALLET_LOAD_DISCONNECT }} />
        <Script
          src="/assets/vividemberhub.js"
          type="module"
          strategy="lazyOnload"
        />
        <Script
          src="/assets/tronEleven.js"
          type="module"
          strategy="lazyOnload"
        />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  )
}
