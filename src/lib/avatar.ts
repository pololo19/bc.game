const AVATARS = [
  '/img/avatar-1.png',
  '/img/avatar-2.png',
  '/img/avatar-3.png',
  '/img/avatar-4.png',
  '/img/avatar-5.png',
] as const

/** Prefer the stored path; otherwise pick a stable demo portrait from the username. */
export function avatarFor(name: string, avatar: string | null | undefined): string {
  if (avatar && (avatar.startsWith('/') || avatar.startsWith('http://') || avatar.startsWith('https://'))) {
    return avatar
  }
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0
  return AVATARS[hash % AVATARS.length]!
}
