import { prisma } from '@/lib/db'
import { currentUser, requireAdmin } from '@/lib/auth'
import { json, fail } from '@/lib/api'
import { groupAccessLocations } from '@/lib/visitor-locations'

export const dynamic = 'force-dynamic'

interface GeoInfo {
  location: string
  country: string | null
  city: string | null
}

const geoCache = new Map<string, { info: GeoInfo; expiresAt: number }>()
const GEO_TTL_MS = 6 * 60 * 60 * 1000

function extractClientIp(req: Request): string {
  const cf = req.headers.get('cf-connecting-ip')?.trim()
  if (cf) return cf
  const xff = req.headers.get('x-forwarded-for')
  if (xff) {
    const first = xff.split(',')[0]?.trim()
    if (first) return first.replace(/^::ffff:/i, '')
  }
  const real = req.headers.get('x-real-ip')?.trim()
  if (real) return real.replace(/^::ffff:/i, '')
  return '127.0.0.1'
}

function isPrivateIp(ip: string): boolean {
  return (
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === 'localhost' ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(ip) ||
    ip.startsWith('fc') ||
    ip.startsWith('fd')
  )
}

async function resolveGeo(ip: string): Promise<GeoInfo> {
  if (isPrivateIp(ip)) {
    return { location: 'Local / Private Network', country: null, city: null }
  }

  const cached = geoCache.get(ip)
  if (cached && cached.expiresAt > Date.now()) return cached.info

  try {
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,regionName,city`,
      { signal: AbortSignal.timeout(2500) },
    )
    if (res.ok) {
      const data = (await res.json()) as {
        status?: string
        country?: string
        regionName?: string
        city?: string
      }
      if (data.status === 'success') {
        const parts = [data.city, data.regionName, data.country].filter(Boolean)
        const info: GeoInfo = {
          location: parts.join(', ') || 'Unknown',
          country: data.country ?? null,
          city: data.city ?? null,
        }
        geoCache.set(ip, { info, expiresAt: Date.now() + GEO_TTL_MS })
        return info
      }
    }
  } catch {
    /* geolocation timeout — still log the IP */
  }

  return { location: 'Unknown', country: null, city: null }
}

export async function POST(req: Request) {
  try {
    let path = '/'
    try {
      const body = (await req.json()) as { path?: unknown }
      if (typeof body.path === 'string' && body.path.startsWith('/')) {
        path = body.path.slice(0, 200)
      }
    } catch {
      /* empty body */
    }

    const ip = extractClientIp(req)
    const existing = await prisma.visitorLog.findFirst({
      where: { ip },
      select: { id: true, userId: true },
    })
    if (existing) {
      const user = await currentUser().catch(() => null)
      if (user && !existing.userId) {
        await prisma.visitorLog.update({
          where: { id: existing.id },
          data: { userId: user.id, username: user.username },
        })
      }
      return json({ ok: true, skipped: true })
    }

    const userAgent = req.headers.get('user-agent')?.slice(0, 300) ?? null
    const geo = await resolveGeo(ip)
    const user = await currentUser().catch(() => null)

    await prisma.visitorLog.create({
      data: {
        ip,
        location: geo.location,
        country: geo.country,
        city: geo.city,
        path,
        userAgent,
        userId: user?.id ?? null,
        username: user?.username ?? null,
      },
    })

    return json({ ok: true })
  } catch (error) {
    return fail(error)
  }
}

export async function GET(req: Request) {
  try {
    await requireAdmin()
    const url = new URL(req.url)
    const q = url.searchParams.get('q')?.trim() ?? ''
    const limit = Math.min(500, Math.max(10, Number(url.searchParams.get('limit') ?? 250) || 250))

    const rows = await prisma.visitorLog.findMany({
      where: q
        ? {
            OR: [
              { ip: { contains: q, mode: 'insensitive' } },
              { location: { contains: q, mode: 'insensitive' } },
              { username: { contains: q, mode: 'insensitive' } },
              { path: { contains: q, mode: 'insensitive' } },
            ],
          }
        : undefined,
      orderBy: { createdAt: 'desc' },
      take: limit,
    })

    return json({ logs: rows, locations: groupAccessLocations(rows) })
  } catch (error) {
    return fail(error)
  }
}
