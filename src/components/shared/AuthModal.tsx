'use client'

import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'

export function AuthModal() {
  const { authOpen, authMode, closeAuth, openAuth, refresh } = useSession()
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isRegister = authMode === 'register'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login'
      const payload = isRegister ? { username, email, password } : { identifier, password }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Something went wrong')

      await refresh()
      closeAuth()
      setPassword('')
      toast.success(isRegister ? 'Welcome — 1,000 USDT demo credits added' : 'Signed in')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={authOpen} onClose={closeAuth} title={isRegister ? 'Create account' : 'Sign in'}>
      <form onSubmit={submit} className="space-y-3">
        {isRegister ? (
          <>
            <Input
              label="Username"
              name="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="highroller"
              autoComplete="username"
              required
            />
            <Input
              label="Email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </>
        ) : (
          <Input
            label="Username or email"
            name="identifier"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoComplete="username"
            required
          />
        )}

        <Input
          label="Password"
          name="password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={isRegister ? 'At least 8 characters' : undefined}
          autoComplete={isRegister ? 'new-password' : 'current-password'}
          required
        />

        {error && (
          <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}

        <Button type="submit" size="lg" loading={busy} className="w-full">
          {isRegister ? 'Create account' : 'Sign in'}
        </Button>

        <p className="pt-1 text-center text-xs text-muted">
          {isRegister ? 'Already have an account?' : 'New here?'}{' '}
          <button
            type="button"
            onClick={() => {
              setError(null)
              openAuth(isRegister ? 'login' : 'register')
            }}
            className="font-semibold text-brand hover:underline"
          >
            {isRegister ? 'Sign in' : 'Create one'}
          </button>
        </p>

        <p className="pt-1 text-center text-[11px] leading-relaxed text-faint">
          Demo platform with play-money balances. No real funds, no real payouts.
        </p>
      </form>
    </Modal>
  )
}
