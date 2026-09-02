import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ['@prisma/client'],
  experimental: {
    // Server Actions used for auth + settings mutations
    serverActions: { bodySizeLimit: '1mb' },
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
