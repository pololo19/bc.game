'use client'

import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { ChevronRight, X } from 'lucide-react'
import type { DepositChainOption } from '@/lib/deposit-chains'
import { cn } from '@/lib/utils'

interface WalletModalLayoutProps {
  titleId: string
  title: string
  prompt: string
  onClose: () => void
  children: ReactNode
}

export function WalletModalLayout({ titleId, title, prompt, onClose, children }: WalletModalLayoutProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleKeyDown)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previous
    }
  }, [onClose])

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-[#000000aa]" onClick={onClose} aria-hidden />
      <div className="pointer-events-none relative flex min-h-full items-start justify-center sm:items-center">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="pointer-events-auto relative flex h-dvh w-full max-w-[799px] flex-col overflow-hidden bg-[#1D293B] text-white shadow-xl sm:h-auto sm:max-h-dvh sm:flex-row sm:rounded-xl"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-0 top-0 z-10 p-5 text-[#98A7B5] transition-transform duration-300 hover:rotate-90 hover:text-white"
          >
            <X className="size-5 stroke-[3]" />
          </button>
          <div className="relative h-[168px] shrink-0 bg-[#1B1C20] sm:h-auto sm:min-h-[min(520px,100dvh)] sm:w-1/2">
            <img src="/img/auth/background.png" alt="" className="absolute inset-0 h-full w-full object-cover brightness-75" />
            <div className="absolute inset-0 grid place-items-center">
              <img src="/img/auth/logo.png" alt="" className="w-[100px] sm:w-[160px] md:w-[220px]" />
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[10px] py-5 sm:px-[30px]">
            <div className="my-auto">
              <h2 id={titleId} className="text-sm font-semibold sm:text-base">{title}</h2>
              <p className="mt-1 text-sm text-[#98A7B5]">{prompt}</p>
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function WalletNetworkButton({
  option,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { option: DepositChainOption }) {
  return (
    <button
      type="button"
      title={option.description}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl border border-transparent bg-[#283548] px-[15px] py-3 text-left transition-colors enabled:hover:border-[#38BDF8] focus-visible:border-[#38BDF8] focus-visible:outline-none disabled:opacity-60',
        className,
      )}
      {...props}
    >
      <img src={option.icon} alt="" className="size-8 shrink-0 object-contain" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{option.label}</span>
        <span className="mt-0.5 block text-xs text-[#98A7B5]">{option.description}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-[#38BDF8]" />
    </button>
  )
}
