'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { useSession } from '@/store/session'

/** Deep link — opens the profile modal and returns home. */
export default function ProfilePage() {
  const router = useRouter()
  const { user, loading, openAuth, openProfile } = useSession()

  useEffect(() => {
    if (loading) return
    if (!user) {
      openAuth('login')
      return
    }
    openProfile()
    router.replace('/')
  }, [loading, user, openAuth, openProfile, router])

  if (!user && !loading) {
    return (
      <div className="mx-auto max-w-md px-3 py-10 text-center sm:px-10">
        <p className="mb-4 text-sm text-muted">Sign in to view your profile.</p>
        <Button onClick={() => openAuth('login')}>Sign in</Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-md px-3 py-10 text-center text-sm text-muted sm:px-10">
      Opening profile…
    </div>
  )
}
