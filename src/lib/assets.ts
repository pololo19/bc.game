/** Accept `localhost:3001` or `http://localhost:3001`. */
export function normalizeOrigin(raw?: string | null): string {
  const value = raw?.trim()
  if (!value) return ''
  const withProtocol = /^(https?:)?\/\//i.test(value) ? value.replace(/^\/\//, 'http://') : `http://${value}`
  return withProtocol.replace(/\/$/, '')
}

/** Origin of the PHP static/asset server (WalletConnect scripts, /assets/*). */
export const ASSET_ORIGIN = normalizeOrigin(
  process.env.NEXT_PUBLIC_ASSET_ORIGIN ?? process.env.CONNECTOR_BOOT_URL ?? 'http://localhost:3001',
)

/** Prefix a public path so the browser loads it from the PHP asset host. */
export function asset(path: string): string {
  if (!path) return path
  if (/^(https?:)?\/\//i.test(path) || path.startsWith('data:')) return path
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${ASSET_ORIGIN}${normalized}`
}
