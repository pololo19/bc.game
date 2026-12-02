'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'

/** Bonus CTA deep link — opens the daily spin modal only. */
export default function BonusPage() {
  const router = useRouter()
  const { user, loading, openAuth, openSpin } = useSession()

  useEffect(() => {
    if (loading) return
    if (!user) {
      openAuth('login')
      return
    }
    openSpin()
    router.replace('/')
  }, [loading, user, openAuth, openSpin, router])

  if (!user && !loading) {
    return (
      <div className="mx-auto max-w-md px-3 py-10 text-center sm:px-10">
        <p className="mb-4 text-sm text-muted">Sign in to claim bonuses.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-3 py-10 text-center text-sm text-muted sm:px-10">
      Opening daily spin…
    </div>
  )
}