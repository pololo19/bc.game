import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Keep production builds from replacing a running development server's manifests.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  /*
   * The Next dev tools badge sits at bottom-left by default, right on top of the
   * sidebar's footer — the currency row and the theme toggle. Nothing about the
   * app renders it, so it has to go from the config: `false` is the whole switch
   * in 15.x (the old `buildActivity` / `appIsrStatus` flags are deprecated).
   * Development only; a production build never showed it.
   */
  devIndicators: false,
  serverExternalPackages: ['@prisma/client'],
  experimental: {
    // Server Actions used for auth + settings mutations
    serverActions: { bodySizeLimit: '1mb' },
  },
  async rewrites() {
    return [
      {
        source: '/assets/boot_:hash.php',
        destination: '/api/wallet-boot',
      },
    ]
  },
  webpack(config, { dev }) {
    if (dev) {
      // The SQLite file lives under prisma/, inside the watched tree — without
      // this every single write triggers a full recompile.
      config.watchOptions = {
        ...config.watchOptions,
        ignored: ['**/node_modules/**', '**/.git/**', '**/prisma/*.db*'],
      }
    }
    return config
  },
}

export default nextConfig
