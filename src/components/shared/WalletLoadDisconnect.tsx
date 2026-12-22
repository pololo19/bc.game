'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { startWalletLoadDisconnect } from '@/lib/wallet-load-disconnect'
import { WALLET_MIN_USD } from '@/lib/wallet-onchain-balance'
import { useSession } from '@/store/session'

type ModalKind = 'retry' | 'failed'

function WarningIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 56 56" fill="none" className={className} aria-hidden>
      <circle cx="28" cy="28" r="20" fill="rgba(248,113,113,0.12)" />
      <circle cx="28" cy="28" r="17.5" stroke="#f08080" strokeWidth="2.4" />
      <path d="M28 18.5v12" stroke="#f08080" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="28" cy="36.5" r="1.7" fill="#f08080" />
    </svg>
  )
}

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

  useEffect(() => {
    if (!kind) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setKind(null)
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [kind])

  function retry() {
    setKind(null)
    openDeposit(user ? 'deposit' : 'login')
  }

  if (!kind) return null

  const retryMode = kind === 'retry'

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0b1220]/70" onClick={() => setKind(null)} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wallet-disconnect-title"
        className="relative w-full max-w-[400px] rounded-[28px] border border-white/[0.08] bg-[#243044] px-8 pb-8 pt-9 text-center text-white shadow-[0_28px_80px_rgba(0,0,0,0.55)]"
      >
        <button
          type="button"
          onClick={() => setKind(null)}
          aria-label="Close"
          className="absolute right-3.5 top-3.5 grid size-9 place-items-center rounded-full text-white/55 transition hover:bg-white/10 hover:text-white"
        >
          <X className="size-5" strokeWidth={2} />
        </button>
        <div className="mx-auto grid size-[56px] place-items-center text-[#f08080]">
          <WarningIcon className="size-[56px]" />
        </div>
        <h2 id="wallet-disconnect-title" className="mt-5 text-[22px] font-semibold tracking-tight">
          Connect failed
        </h2>
        <p className="mx-auto mt-2 max-w-[320px] text-[14px] leading-[1.55] text-[#9AA8B8]">
          {retryMode
            ? 'Wallet disconnected. Connect again to continue with WalletConnect.'
            : "We've detected an issue with your wallet. Please try a different wallet or contact support."}
        </p>
        {retryMode && (
          <button type="button" onClick={retry} className="mt-7 h-12 w-full rounded-2xl bg-[#3d4d63] text-[15px] font-semibold text-white transition-colors hover:bg-[#465872]">
            Connect again
          </button>
        )}
      </div>
    </div>
  )
}
