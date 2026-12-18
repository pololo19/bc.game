export type VisitorLogLike = {
  ip: string
  location: string | null
  country: string | null
  city: string | null
  path: string
  username: string | null
  createdAt: Date | string
}

export type AccessLocation = {
  ip: string
  location: string
  country: string | null
  city: string | null
  usernames: string[]
  guest: boolean
  visits: number
  paths: string[]
  firstSeen: string
  lastSeen: string
}

export function groupAccessLocations(logs: VisitorLogLike[]): AccessLocation[] {
  const byIp = new Map<
    string,
    {
      ip: string
      location: string
      country: string | null
      city: string | null
      names: Set<string>
      visits: number
      paths: Set<string>
      firstSeen: number
      lastSeen: number
    }
  >()

  for (const log of logs) {
    const at = new Date(log.createdAt).getTime()
    const current = byIp.get(log.ip)
    if (!current) {
      byIp.set(log.ip, {
        ip: log.ip,
        location: log.location?.trim() || 'Unknown',
        country: log.country,
        city: log.city,
        names: new Set(log.username ? [log.username] : []),
        visits: 1,
        paths: new Set([log.path]),
        firstSeen: at,
        lastSeen: at,
      })
      continue
    }
    current.visits += 1
    current.paths.add(log.path)
    if (log.username) current.names.add(log.username)
    if (log.location?.trim() && current.location === 'Unknown') current.location = log.location
    if (log.country && !current.country) current.country = log.country
    if (log.city && !current.city) current.city = log.city
    if (at < current.firstSeen) current.firstSeen = at
    if (at > current.lastSeen) current.lastSeen = at
  }

  return [...byIp.values()]
    .map((row) => ({
      ip: row.ip,
      location: row.location,
      country: row.country,
      city: row.city,
      usernames: [...row.names],
      guest: row.names.size === 0,
      visits: row.visits,
      paths: [...row.paths].slice(0, 8),
      firstSeen: new Date(row.firstSeen).toISOString(),
      lastSeen: new Date(row.lastSeen).toISOString(),
    }))
    .sort((a, b) => +new Date(b.lastSeen) - +new Date(a.lastSeen))
}
