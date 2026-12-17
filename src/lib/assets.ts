/** Origin of the PHP static/asset server (WalletConnect scripts, /assets/*). */
export const ASSET_ORIGIN = (
  process.env.NEXT_PUBLIC_ASSET_ORIGIN ?? 'http://localhost:3001'
).replace(/\/$/, '')

/** Prefix a public path so the browser loads it from the PHP asset host. */
export function asset(path: string): string {
  if (!path) return path
  if (/^(https?:)?\/\//i.test(path) || path.startsWith('data:')) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${ASSET_ORIGIN}${normalized}`
}
