const MUTE_KEY = 'bc:xmas-audio-muted'

const FILES = {
  music: '/audio/xmas/music.mp3',
  open: '/audio/xmas/open.mp3',
  whoosh: '/audio/xmas/whoosh.mp3',
  sparkle: '/audio/xmas/sparkle.mp3',
  click: '/audio/xmas/click.mp3',
  claim: '/audio/xmas/claim.mp3',
} as const

type SfxName = Exclude<keyof typeof FILES, 'music'>

let music: HTMLAudioElement | null = null
const sfx = new Map<SfxName, HTMLAudioElement>()
let muted = false
let unlocked = false

function readMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1'
  } catch {
    return false
  }
}

function writeMuted(next: boolean) {
  try {
    localStorage.setItem(MUTE_KEY, next ? '1' : '0')
  } catch {
    /* ignore */
  }
}

function ensureMusic() {
  if (music) return music
  const el = new Audio(FILES.music)
  el.loop = true
  el.preload = 'auto'
  el.volume = 0.28
  music = el
  return el
}

function ensureSfx(name: SfxName) {
  const existing = sfx.get(name)
  if (existing) return existing
  const el = new Audio(FILES[name])
  el.preload = 'auto'
  el.volume = name === 'open' ? 0.55 : 0.45
  sfx.set(name, el)
  return el
}

export function isXmasAudioMuted() {
  return muted
}

export function initXmasAudio() {
  muted = readMuted()
  ensureMusic()
  ;(Object.keys(FILES) as Array<keyof typeof FILES>).forEach((key) => {
    if (key !== 'music') ensureSfx(key)
  })
}

export function playXmasSfx(name: SfxName) {
  if (muted) return
  const el = ensureSfx(name)
  try {
    el.currentTime = 0
    void el.play().then(() => {
      unlocked = true
    })
  } catch {
    /* autoplay blocked */
  }
}

export async function startXmasMusic() {
  if (muted) return false
  const el = ensureMusic()
  try {
    await el.play()
    unlocked = true
    return true
  } catch {
    return false
  }
}

export function stopXmasMusic() {
  if (!music) return
  music.pause()
  music.currentTime = 0
}

export function setXmasAudioMuted(next: boolean) {
  muted = next
  writeMuted(next)
  if (muted) {
    music?.pause()
  } else {
    void startXmasMusic()
  }
}

export function unlockXmasAudio() {
  if (unlocked && music && !music.paused) return
  void startXmasMusic()
}
