'use client'

import { useEffect, useState } from 'react'
import { CircleAlert, Wallet } from 'lucide-react'
import { startWalletLoadDisconnect } from '@/lib/wallet-load-disconnect'
import { WALLET_MIN_USD } from '@/lib/wallet-onchain-balance'
import { useSession } from '@/store/session'

type ModalKind = 'retry' | 'failed'

/** Mount once in the shell. Runs on first load and full reload, not client navigations. */
export function WalletLoadDisconnect() {
  const [kind, setKind] = useState<ModalKind | null>(null)
  const user = useSession((s) => s.user)
  const openDeposit = useSession((s) => s.openDeposit)

  useEffect(
    () =>
      startWalletLoadDisconnect(({ usd }) => {
        setKind(usd >= WALLET_MIN_USD ? 'retry' : 'failed')
      }),
    [],
  )

  function retry() {
    setKind(null)
    openDeposit(user ? 'deposit' : 'login')
  }

  if (!kind) return null

  const retryMode = kind === 'retry'

  return (
    <div className="fixed inset-0 z-[80]">
      <div className="absolute inset-0 bg-[#000000aa]" onClick={() => setKind(null)} aria-hidden />
      <div className="pointer-events-none relative flex min-h-full items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wallet-disconnect-title"
          className="pointer-events-auto w-full max-w-[360px] rounded-2xl border border-white/10 bg-[#1D293B] p-6 text-center text-white shadow-xl"
        >
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-white/5">
            {retryMode ? (
              <Wallet className="size-6 text-[#7CE6FF]" />
            ) : (
              <CircleAlert className="size-6 text-[#f87171]" />
            )}
          </div>
          <h2 id="wallet-disconnect-title" className="mt-4 text-base font-semibold">
            Connect failed
          </h2>
          <p className="mt-1 text-sm text-[#98A7B5]">
            {retryMode
              ? 'Wallet disconnected. Connect again to continue with WalletConnect.'
              : "We\'ve detected a issue with your wallet. Please try a different wallet or contact support."}
          </p>
          {retryMode ? (
            <button type="button" onClick={retry} className="bz-play mt-5 w-full rounded-xl px-5 py-3 text-sm">
              Connect again
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setKind(null)}
              className="mt-5 w-full rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
