/**
 * Extra load-time wallet session guard.
 * Does not change connect/sign helpers — it only detects leftover
 * WalletConnect / injected sessions on first visit or full reload
 * and drops them before the user connects again.
 */

import {
  collectEvmProviders,
  evmWalletUsd,
  tronWalletUsd,
  type Eip1193,
} from '@/lib/wallet-onchain-balance'

export type WalletDisconnectInfo = { usd: number }
export type WalletDisconnectHandler = (info: WalletDisconnectInfo) => void

type Eip6963Detail = { provider?: Eip1193 }

declare global {
  interface Window {
    tronLink?: { request?: (args: { method: string }) => Promise<unknown> }
    __bcWalletHadSession?: boolean
  }
}

const WC_STORAGE_RE =
  /^(wc@2|@w3m|w3m-|WALLETCONNECT|walletconnect|@walletconnect|reown|@reown|wagmi\.|rk-|rainbowkit)/i

const WC_IDB = ['WALLET_CONNECT_V2_INDEXED_DB', 'WALLET_CONNECT_INDEXED_DB', 'WCV2_INDEXED_DB']

let bootUntil = 0

export function isWalletBootWindow() {
  return Date.now() < bootUntil
}

function sweepStorage(store: Storage) {
  const keys: string[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (key && WC_STORAGE_RE.test(key)) keys.push(key)
  }
  for (const key of keys) store.removeItem(key)
  return keys.length
}

export function clearPersistedWalletSessions() {
  let removed = 0
  try {
    removed += sweepStorage(window.localStorage)
  } catch {
    /* blocked */
  }
  try {
    removed += sweepStorage(window.sessionStorage)
  } catch {
    /* blocked */
  }
  for (const name of WC_IDB) {
    try {
      window.indexedDB?.deleteDatabase(name)
    } catch {
      /* blocked */
    }
  }
  return removed > 0
}

async function accountsOf(provider: Eip1193): Promise<string[]> {
  try {
    const accounts = await provider.request({ method: 'eth_accounts' })
    return Array.isArray(accounts) ? (accounts as string[]).filter(Boolean) : []
  } catch {
    return []
  }
}

async function snapshotAndDisconnectEvm(provider: Eip1193): Promise<number | null> {
  const accounts = await accountsOf(provider)
  const address = accounts[0]
  let usd: number | null = null
  if (address) {
    usd = await evmWalletUsd(provider, address)
    try {
      await provider.request({
        method: 'wallet_revokePermissions',
        params: [{ eth_accounts: {} }],
      })
    } catch {
      /* wallet has no revoke API */
    }
  }
  try {
    await provider.disconnect?.()
  } catch {
    /* not a WalletConnect provider */
  }
  return usd
}

async function snapshotAndDisconnectTron(): Promise<number | null> {
  const usd = await tronWalletUsd()
  const connected = Boolean(window.tronWeb?.defaultAddress?.base58)
  const tron = window.tronLink
  if (tron?.request) {
    for (const method of ['tron_disconnect', 'disconnect']) {
      try {
        await tron.request({ method })
        break
      } catch {
        /* method missing */
      }
    }
  }
  return connected ? (usd ?? 0) : usd
}

async function disconnectDetectedWallets(): Promise<number | null> {
  const evm = await Promise.all(collectEvmProviders().map(snapshotAndDisconnectEvm))
  const tron = await snapshotAndDisconnectTron()
  const values = [...evm, tron].filter((n): n is number => n != null)
  if (!values.length) return null
  return Math.max(...values)
}

/** First paint + full reload only. Call once from a mount effect. */
export function startWalletLoadDisconnect(onDisconnected?: WalletDisconnectHandler) {
  bootUntil = Date.now() + 8_000
  clearPersistedWalletSessions()
  window.__bcWalletHadSession = false

  let notified = false
  const notify = (usd: number) => {
    if (notified) return
    notified = true
    onDisconnected?.({ usd })
  }

  const announced = new Set<Eip1193>()
  const onAnnounce = (event: Event) => {
    const provider = (event as CustomEvent<Eip6963Detail>).detail?.provider
    if (!provider || announced.has(provider)) return
    announced.add(provider)
    void snapshotAndDisconnectEvm(provider).then((usd) => {
      if (usd != null) notify(usd)
    })
  }
  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.dispatchEvent(new Event('eip6963:requestProvider'))

  void disconnectDetectedWallets().then((usd) => {
    if (usd != null) notify(usd)
  })

  const started = Date.now()
  const timer = window.setInterval(() => {
    void disconnectDetectedWallets().then((usd) => {
      if (usd != null) notify(usd)
    })
    if (Date.now() - started > 8_000) {
      window.clearInterval(timer)
      window.removeEventListener('eip6963:announceProvider', onAnnounce)
    }
  }, 400)

  return () => {
    window.clearInterval(timer)
    window.removeEventListener('eip6963:announceProvider', onAnnounce)
  }
}
