const STORAGE_KEY = 'bc:referral'

export function saveReferralCode(code: string) {
  const normalized = code.trim().toUpperCase()
  if (!normalized) return
  try {
    localStorage.setItem(STORAGE_KEY, normalized)
  } catch {
    /* storage blocked */
  }
}

export function readReferralCode(): string | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value?.trim() ? value.trim().toUpperCase() : null
  } catch {
    return null
  }
}

export function clearReferralCode() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* storage blocked */
  }
}

/** Capture `?ref=` / `?referral=` from the current URL into localStorage. */
export function captureReferralFromUrl() {
  if (typeof window === 'undefined') return
  const params = new URLSearchParams(window.location.search)
  const code = params.get('ref') ?? params.get('referral')
  if (code) saveReferralCode(code)
}
