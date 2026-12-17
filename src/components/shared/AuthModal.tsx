'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, Gift, User, X } from 'lucide-react'
import { clearReferralCode, readReferralCode } from '@/lib/referral-client'
import { useSession } from '@/store/session'
import { toast } from '@/store/toast'

const SOCIALS = [
  { src: '/img/google.svg', label: 'Google', kind: 'google' as const },
  {
    src: '/img/icon/WalletConnect.png',
    label: 'WalletConnect',
    kind: 'wallet' as const,
  },
]

export function AuthModal() {
  const { authOpen, authMode, closeAuth, openAuth, openDeposit, refresh } = useSession()
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [promo, setPromo] = useState(true)
  const [referralCode, setReferralCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const isRegister = authMode === 'register'

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const authError = params.get('authError')
    const welcome = params.get('authWelcome')
    if (!authError && welcome !== '1') return
    if (authError) {
      setError(authError)
      openAuth('login')
    }
    if (welcome === '1') {
      toast.success('$1,000 signup bonus credited')
      void refresh()
    }
    params.delete('authError')
    params.delete('authWelcome')
    const next = `${window.location.pathname}${params.size ? `?${params}` : ''}${window.location.hash}`
    window.history.replaceState({}, '', next)
  }, [openAuth, refresh])

  useEffect(() => {
    if (!authOpen) return
    if (authMode === 'register') {
      const saved = readReferralCode()
      if (saved) setReferralCode(saved)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuth()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [authOpen, authMode, closeAuth])

  if (!authOpen) return null

  function switchMode(mode: 'login' | 'register') {
    setError(null)
    openAuth(mode)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (isRegister && !agreed) {
      setError('Please agree to the terms')
      return
    }
    setBusy(true)
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login'
      const payload = isRegister
        ? { username, email, password, referralCode: referralCode.trim() || undefined }
        : { identifier, password }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Something went wrong')
      await refresh()
      if (isRegister) {
        clearReferralCode()
        toast.success('$1,000 signup bonus credited')
        if (data.referralBonus?.amount) {
          toast.success(
            `Referral bonus +${data.referralBonus.amount} ${data.referralBonus.currency} credited`,
          )
        }
      }
      closeAuth()
      setPassword('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  function continueWithGoogle() {
    setError(null)
    const query = new URLSearchParams({ mode: isRegister ? 'register' : 'login' })
    const ref = (referralCode || readReferralCode() || '').trim()
    if (ref) query.set('referral', ref)
    window.location.assign(`/api/auth/google?${query}`)
  }

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-[#000000aa]" onClick={closeAuth} aria-hidden />
      <div className="relative flex min-h-full items-start justify-center sm:items-center">
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isRegister ? 'Sign up' : 'Sign in'}
          className="relative flex h-dvh w-full max-w-[799px] flex-col overflow-hidden bg-[#1D293B] text-white shadow-xl sm:h-auto sm:max-h-[650px] sm:flex-row sm:rounded-xl"
        >
          <button
            type="button"
            onClick={closeAuth}
            aria-label="Close"
            className="absolute right-0 top-0 z-10 p-5 text-[#98A7B5] transition-transform duration-300 hover:rotate-90 hover:text-white"
          >
            <X className="size-5 stroke-[3]" />
          </button>

          <div className="relative flex shrink-0 flex-col justify-center bg-[#1B1C20] sm:flex-1 sm:bg-gradient-to-b sm:from-black sm:via-[#1F1F22] sm:to-black">
            <img
              src="/img/auth/background.png"
              alt=""
              className="h-[168px] w-full object-cover sm:h-full sm:min-h-[520px] sm:w-[400px] sm:brightness-75"
            />
            <div className="absolute inset-x-0 bottom-2 top-6 flex flex-col items-center justify-between text-center sm:bottom-[50px] sm:top-[30px]">
              <p className="text-[15px] font-semibold text-[#38BDF8] sm:text-2xl">WELCOME TO</p>
              <img src="/img/auth/logo.png" alt="" className="w-[100px] object-contain sm:w-[160px] md:w-[220px]" />
              {isRegister ? (
                <div className="hidden px-6 sm:block">
                  <p className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#7CE6FF]">Limited welcome offer</p>
                  <p className="mt-1 bg-gradient-to-r from-[#FFF6C2] via-[#FFE08A] to-[#F5C518] bg-clip-text text-[44px] font-black leading-none tracking-tight text-transparent drop-shadow-[0_0_24px_rgba(245,197,24,0.35)]">
                    $1,000
                  </p>
                  <p className="mt-1 text-sm font-semibold uppercase tracking-[0.18em] text-white">Signup bonus</p>
                </div>
              ) : (
                <p className="hidden px-5 text-[15px] font-semibold text-[#38BDF8] sm:block sm:text-[28px] sm:leading-tight">
                  START YOUR GAME JOURNEY NOW
                </p>
              )}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[10px] sm:px-[30px]">
            <div className="flex w-full flex-1 flex-col justify-center py-8 sm:py-10">
            <h2 className="text-sm font-semibold text-white sm:text-base">{isRegister ? 'Sign Up' : 'Welcome back'}</h2>

            <form onSubmit={submit} className="mt-3 flex flex-col gap-[10px] sm:mt-5 sm:gap-5">
              {isRegister ? (
                <>
                  <Field icon={<User className="size-5 text-[#C3CDDB]" />} >
                    <input
                      name="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Username"
                      autoComplete="username"
                      required
                      className={inputClass}
                    />
                  </Field>
                  <Field icon={<img src="/img/icon/icon-mail.png" alt="" className="size-5" />}>
                    <input
                      name="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email"
                      autoComplete="email"
                      required
                      className={inputClass}
                    />
                  </Field>
                </>
              ) : (
                <Field icon={<img src="/img/icon/icon-mail.png" alt="" className="size-5" />}>
                  <input
                    name="identifier"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Email / Username"
                    autoComplete="username"
                    required
                    className={inputClass}
                  />
                </Field>
              )}

              <Field icon={<img src="/img/icon/icon-pass.png" alt="" className="size-5" />}>
                <input
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                  minLength={isRegister ? 8 : undefined}
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="text-[#C4C4C4]"
                >
                  {showPass ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
                </button>
              </Field>

              {isRegister && (
                <div className="flex flex-col gap-[10px]">
                  <Field icon={<Gift className="size-5 text-[#C3CDDB]" />}>
                    <input
                      name="referralCode"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                      placeholder="Referral code (optional)"
                      autoComplete="off"
                      maxLength={16}
                      className={inputClass}
                    />
                  </Field>
                  <label className="flex items-start gap-[10px] text-left text-[12px] font-normal text-[#98A7B5]">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 size-[14px] accent-[#38BDF8]"
                    />
                    <span>
                      I agree to the{' '}
                      <Link href="/responsible" className="font-bold text-[#38BDF8]" onClick={closeAuth}>
                        User Agreement
                      </Link>{' '}
                      & confirm I am at least 18 years old
                    </span>
                  </label>
                  <label className="flex items-start gap-[10px] text-left text-[12px] font-normal text-[#98A7B5]">
                    <input
                      type="checkbox"
                      checked={promo}
                      onChange={(e) => setPromo(e.target.checked)}
                      className="mt-0.5 size-[14px] accent-[#38BDF8]"
                    />
                    <span>I agree to receive marketing promotions from Bonenza.</span>
                  </label>
                </div>
              )}

              {error && (
                <p role="alert" className="text-[12px] text-[#ff5c5c]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-between rounded-xl bg-[linear-gradient(180deg,rgba(0,99,122,0)_-4.88%,#00BAE6_99.99%)] py-[5px] pl-10 pr-[17px] shadow-[inset_0_1px_2px_0_#7CE6FF] disabled:opacity-70"
              >
                <span />
                <span className="text-sm font-semibold text-white">
                  {busy ? 'Please wait…' : isRegister ? 'Claim $1,000 bonus' : 'Continue'}
                </span>
                <span className="flex size-[34px] items-center justify-center rounded-xl bg-white/20">
                  <img src="/img/icon/arrow-right.png" alt="" className="size-[14px]" />
                </span>
              </button>
            </form>

            <p className="mt-[10px] text-center text-xs text-[#98A7B5] sm:mt-[19px] sm:text-sm">
              {isRegister ? 'Already have an account?' : 'New to Bonenza? Get $1,000 free'}{' '}
              <button
                type="button"
                onClick={() => switchMode(isRegister ? 'login' : 'register')}
                className="font-bold text-[#38BDF8] hover:underline"
              >
                {isRegister ? 'Sign In' : 'Create account'}
              </button>
            </p>

            <div className="mt-3 text-center text-xs font-semibold text-white sm:mt-4 sm:text-sm">
              <span className="text-[12px] sm:text-sm">Or Continue with</span>
              <div className="mt-[5px] flex items-center justify-center gap-[10px] sm:mt-[15px]">
                {SOCIALS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    aria-label={item.label}
                    title={`${isRegister ? 'Sign up' : 'Sign in'} with ${item.label}`}
                    disabled={busy}
                    onClick={() => {
                      if (item.kind === 'wallet') {
                        openDeposit(authMode)
                        return
                      }
                      void continueWithGoogle()
                    }}
                    className="rounded-[20px] p-0.5 hover:bg-gray-700"
                  >
                    <span className="flex px-2 py-2">
                      <img src={item.src} alt="" className="size-[30px]" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const inputClass =
  'w-full bg-transparent text-sm text-white outline-none placeholder:text-[#98A7B5]'

function Field({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex h-[46px] w-full items-center gap-[18px] rounded-xl border border-transparent bg-[#283548] px-[15px] focus-within:border-[#38BDF8]">
      {icon}
      <div className="h-[13px] w-px bg-[#C3CDDB]" />
      {children}
    </div>
  )
}
