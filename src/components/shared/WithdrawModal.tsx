'use client'

import { WalletModalLayout, WalletNetworkButton } from '@/components/shared/WalletModalLayout'
import { WALLET_CONNECT_OPTIONS } from '@/lib/deposit-chains'
import { useSession } from '@/store/session'

export function WithdrawModal() {
  const { withdrawOpen, closeWithdraw } = useSession()

  if (!withdrawOpen) return null

  return (
    <WalletModalLayout
      titleId="withdraw-title"
      title="Withdraw"
      prompt="Choose how you want to withdraw"
      onClose={closeWithdraw}
    >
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
