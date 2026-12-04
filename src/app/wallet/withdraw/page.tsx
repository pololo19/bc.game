'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'

/** Legacy route — opens the withdraw modal and returns to wallet. */
export default function WithdrawPage() {
  const router = useRouter()
  const { user, openAuth, openWithdraw } = useSession()

  useEffect(() => {
    if (!user) {
      openAuth('login')
      return
    }
    openWithdraw()
    router.replace('/wallet')
  }, [user, openAuth, openWithdraw, router])

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-3 py-10 text-center sm:px-10">
        <p className="mb-4 text-sm text-muted">Sign in to withdraw.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-3 py-10 text-center text-sm text-muted sm:px-10">
      Opening withdraw…
    </div>
  )
}
