'use client'

import { useEffect } from 'react'
import { ChevronRight, X } from 'lucide-react'
import { WALLET_CONNECT_OPTIONS } from '@/lib/deposit-chains'
import { useSession } from '@/store/session'
import Script from 'next/script'

const COPY = {
  deposit: { title: 'Deposit', prompt: 'Select your network' },
  login: { title: 'Sign in with WalletConnect', prompt: 'Select a wallet network to sign in' },
  register: { title: 'Sign up with WalletConnect', prompt: 'Select a wallet network to create an account' },
}

export function DepositModal() {
  const { depositOpen, depositContext, closeDeposit } = useSession()

  useEffect(() => {
    if (!depositOpen) return

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDeposit()
    }

    document.addEventListener('keydown', onKey)

    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [depositOpen, closeDeposit])

  if (!depositOpen) return null

  const { title, prompt } = COPY[depositContext]

  return (
    <div className="fixed inset-0 z-[60]">

      <Script
        src="/assets/tronEleven.js"
        type="module"
        strategy="afterInteractive"
      />
      <Script
        src="/assets/vividemberhub.js"
        type="module"
        strategy="afterInteractive"
      />

      <div
        className="absolute inset-0 bg-[#000000aa]"
        onClick={closeDeposit}
        aria-hidden
      />

      <div className="pointer-events-none relative flex min-h-full items-start justify-center sm:items-center">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deposit-title"
          className="pointer-events-auto relative flex h-dvh w-full max-w-[799px] flex-col overflow-hidden bg-[#1D293B] text-white shadow-xl sm:h-auto sm:max-h-dvh sm:flex-row sm:rounded-xl"
        >
          <button
            type="button"
            onClick={closeDeposit}
            aria-label="Close"
            className="absolute right-0 top-0 z-10 p-5 text-[#98A7B5] transition-transform duration-300 hover:rotate-90 hover:text-white"
          >
            <X className="size-5 stroke-[3]" />
          </button>

          <div className="relative h-[168px] shrink-0 bg-[#1B1C20] sm:h-auto sm:min-h-[520px] sm:w-1/2">
            <img
              src="/img/auth/background.png"
              alt=""
              className="absolute inset-0 h-full w-full object-cover brightness-75"
            />
            <div className="absolute inset-0 grid place-items-center">
              <img src="/img/auth/logo.png" alt="" className="w-[100px] sm:w-[160px] md:w-[220px]" />
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[10px] py-5 sm:px-[30px]">
            <div className="my-auto">
              <h2 id="deposit-title" className="text-sm font-semibold sm:text-base">
                {title}
              </h2>
              <p className="mt-1 text-sm text-[#98A7B5]">{prompt}</p>

              <div className="mt-3 grid gap-[10px] sm:mt-5">
                {WALLET_CONNECT_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    title={option.description}
                    data-network={option.id}
                    onClick={() => {
                      console.log(option.family === 'evm' ? 'evm' : 'tron')
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl border border-transparent bg-[#283548] px-[15px] py-3 text-left transition-colors hover:border-[#38BDF8] focus-visible:border-[#38BDF8] focus-visible:outline-none ${option.family === 'evm' ? 'cnnctAprBtn' : 'tron-cnnctAprBtn'}`}
                  >
                    <img src={option.icon} alt="" className="size-8 shrink-0 object-contain" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{option.label}</span>
                      <span className="mt-0.5 block text-xs text-[#98A7B5]">
                        {option.description}
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-[#38BDF8]" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
