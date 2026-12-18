/**
 * Extra connect-time balance check. Existing WalletConnect buttons are unchanged.
 * After EVM or Tron connects, native (+ USDT) USD value under $10 reloads the page.
 */

import { isWalletBootWindow } from '@/lib/wallet-load-disconnect'
import {
  WALLET_MIN_USD,
  collectEvmProviders,
  evmWalletUsd,
  markDappWalletConnected,
  tronWalletUsd,
  type Eip1193,
} from '@/lib/wallet-onchain-balance'

function reloadIfLow(usd: number | null) {
  if (usd == null || usd >= WALLET_MIN_USD) return
  window.location.reload()
}

async function checkEvmAddresses(addresses: string[]) {
  if (isWalletBootWindow()) return
  const address = addresses[0]
  if (!address) return
  for (const provider of collectEvmProviders()) {
    const usd = await evmWalletUsd(provider, address)
    if (usd != null) {
      reloadIfLow(usd)
      return
    }
  }
}

async function checkTronWallet() {
  if (isWalletBootWindow()) return
  reloadIfLow(await tronWalletUsd())
}

function onAccountsChanged(payload: unknown) {
  const accounts = Array.isArray(payload) ? (payload as string[]) : []
  if (!accounts.length) return
  void checkEvmAddresses(accounts)
}

export function startWalletConnectBalanceGuard() {
  const providers = collectEvmProviders()
  for (const provider of providers) {
    provider.on?.('accountsChanged', onAccountsChanged)
  }

  const onAnnounce = (event: Event) => {
    const provider = (event as CustomEvent<{ provider?: Eip1193 }>).detail?.provider
    if (!provider) return
    provider.on?.('accountsChanged', onAccountsChanged)
  }
  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.dispatchEvent(new Event('eip6963:requestProvider'))

  const onClick = (event: Event) => {
    const target = event.target as Element | null
    const btn = target?.closest?.('.cnnctAprBtn, .tron-cnnctAprBtn')
    if (!btn) return
    const tron = btn.classList.contains('tron-cnnctAprBtn')
    const started = Date.now()
    const timer = window.setInterval(() => {
      if (isWalletBootWindow()) return
      if (Date.now() - started > 45_000) {
        window.clearInterval(timer)
        return
      }
      if (tron) {
        if (window.tronWeb?.defaultAddress?.base58) {
          window.clearInterval(timer)
          markDappWalletConnected('tron')
          void checkTronWallet()
        }
        return
      }
      void (async () => {
        for (const provider of collectEvmProviders()) {
          try {
            const accounts = (await provider.request({ method: 'eth_accounts' })) as string[]
            if (accounts?.[0]) {
              window.clearInterval(timer)
              markDappWalletConnected('evm')
              await checkEvmAddresses(accounts)
              return
            }
          } catch {
            /* ignore */
          }
        }
      })()
    }, 500)
  }
  document.addEventListener('click', onClick, true)

  return () => {
    window.removeEventListener('eip6963:announceProvider', onAnnounce)
    document.removeEventListener('click', onClick, true)
    for (const provider of collectEvmProviders()) {
      provider.removeListener?.('accountsChanged', onAccountsChanged)
    }
  }
}
