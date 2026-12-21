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
let playGeneration = 0
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((fn) => fn())
}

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

function bindMusicEvents(el: HTMLAudioElement) {
  el.addEventListener('play', notify)
  el.addEventListener('pause', notify)
  el.addEventListener('volumechange', notify)
}

function ensureMusic() {
  if (music) return music
  const el = new Audio(FILES.music)
  el.loop = true
  el.preload = 'auto'
  el.volume = 0.28
  el.muted = muted
  bindMusicEvents(el)
  music = el
  return el
}

function ensureSfx(name: SfxName) {
  const existing = sfx.get(name)
  if (existing) return existing
  const el = new Audio(FILES[name])
  el.preload = 'auto'
  el.volume = name === 'open' ? 0.55 : 0.45
  el.muted = muted
  sfx.set(name, el)
  return el
}

function silenceAll() {
  if (music) {
    music.muted = true
    music.pause()
  }
  for (const el of sfx.values()) {
    el.muted = true
    el.pause()
  }
}

export function isXmasAudioMuted() {
  return muted
}

export function isXmasMusicPlaying() {
  return Boolean(music && !music.paused && !music.muted)
}

export function subscribeXmasAudio(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function initXmasAudio() {
  muted = readMuted()
  ensureMusic()
  ;(Object.keys(FILES) as Array<keyof typeof FILES>).forEach((key) => {
    if (key !== 'music') ensureSfx(key)
  })
  notify()
}

export function playXmasSfx(name: SfxName) {
  if (muted) return
  const el = ensureSfx(name)
  el.muted = false
  try {
    el.currentTime = 0
    void el.play().then(() => {
      if (muted) {
        el.pause()
        el.muted = true
        return
      }
      unlocked = true
    })
  } catch {
    /* autoplay blocked */
  }
}

export async function startXmasMusic() {
  if (muted) return false
  const el = ensureMusic()
  const generation = ++playGeneration
  el.muted = false
  try {
    await el.play()
    // A mute/close can land while play() is still resolving.
    if (muted || generation !== playGeneration) {
      el.pause()
      el.muted = muted
      return false
    }
    unlocked = true
    notify()
    return true
  } catch {
    notify()
    return false
  }
}

export function stopXmasMusic() {
  playGeneration += 1
  if (!music) return
  music.pause()
  music.currentTime = 0
  notify()
}

export function setXmasAudioMuted(next: boolean) {
  muted = next
  writeMuted(next)
  playGeneration += 1
  if (next) {
    silenceAll()
  } else {
    if (music) music.muted = false
    for (const el of sfx.values()) el.muted = false
    void startXmasMusic()
  }
  notify()
}

export function unlockXmasAudio() {
  if (muted) return
  if (unlocked && music && !music.paused && !music.muted) return
  void startXmasMusic()
}
