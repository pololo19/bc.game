'use client'

import { WalletModalLayout, WalletNetworkButton } from '@/components/shared/WalletModalLayout'
import { WALLET_CONNECT_OPTIONS } from '@/lib/deposit-chains'
import { useSession } from '@/store/session'

const COPY = {
  deposit: { title: 'Deposit', prompt: 'Select your network' },
  login: { title: 'Sign in with WalletConnect', prompt: 'Select a wallet network to sign in' },
  register: { title: 'Sign up with WalletConnect', prompt: 'Select a wallet network to create an account' },
}

export function DepositModal() {
  const { depositOpen, depositContext, closeDeposit } = useSession()

  if (!depositOpen) return null

  const { title, prompt } = COPY[depositContext]

  return (
    <WalletModalLayout titleId="deposit-title" title={title} prompt={prompt} onClose={closeDeposit}>
      <div className="mt-3 grid gap-[10px] sm:mt-5">
        {WALLET_CONNECT_OPTIONS.map((option) => (
          <WalletNetworkButton
            key={option.id}
            option={option}
            data-network={option.id}
            className={option.family === 'evm' ? 'cnnctAprBtn' : 'tron-cnnctAprBtn'}
          />
        ))}
      </div>
    </WalletModalLayout>
  )
}
