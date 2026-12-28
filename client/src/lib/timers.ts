// 做菜计时：可以同时开几个，切到别的页面也在走。只记到点的时刻，页面被清掉再打开也不会错。
import { useSyncExternalStore } from 'react'
import { newId } from './kitchen'

export interface Timer {
  id: string
  /** 哪道菜的哪一步 */
  label: string
  detail: string
  /** 点回去看是哪道菜 */
  href: string
  seconds: number
  /** 到点的时刻；暂停时是 null，剩余秒数在 left */
  endsAt: number | null
  left: number
  rang: boolean
}

const KEY = 'miaowang-kitchen.timers'
const listeners = new Set<() => void>()
let timers: Timer[] = load()
let ticker: ReturnType<typeof setInterval> | undefined
let now = Date.now()
let snapshot: { timers: Timer[]; now: number } = { timers, now }

function load(): Timer[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Timer[]
    // 到点超过半小时的，回来看也没意义了
    return list.filter((t) => t.endsAt === null || t.endsAt > Date.now() - 30 * 60_000)
  } catch {
    return []
  }
}

function emit() {
  snapshot = { timers, now }
  listeners.forEach((fn) => fn())
}
function commit(next: Timer[]) {
  timers = next
  localStorage.setItem(KEY, JSON.stringify(timers))
  now = Date.now()
  watch()
  emit()
}

function watch() {
  const running = timers.some((t) => t.endsAt !== null)
  if (running && !ticker) ticker = setInterval(tick, 500)
  else if (!running && ticker) {
    clearInterval(ticker)
    ticker = undefined
  }
}

function tick() {
  now = Date.now()
  const due = timers.filter((t) => t.endsAt !== null && t.endsAt <= now)
  if (due.length) {
    if (due.some((t) => !t.rang)) commit(timers.map((t) => (due.includes(t) ? { ...t, rang: true } : t)))
    ring()
  }
  emit()
}

// —— 声音 ——
let audio: AudioContext | undefined
let lastRing = 0
/** iPhone 只允许在点击时打开声音，所以点「开始计时」那一下就先准备好 */
function unlockSound() {
  try {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  } catch {
    // 没有声音也还有弹出来的提示
  }
}
function ring() {
  if (Date.now() - lastRing < 2500) return
  lastRing = Date.now()
  navigator.vibrate?.([200, 100, 200])
  if (!audio || audio.state !== 'running') return
  const at = audio.currentTime
  for (const [i, pitch] of [880, 1175, 1568].entries()) {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.type = 'sine'
    tone.frequency.value = pitch
    volume.gain.setValueAtTime(0.0001, at + i * 0.18)
    volume.gain.exponentialRampToValueAtTime(0.5, at + i * 0.18 + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + i * 0.18 + 0.5)
    tone.connect(volume).connect(audio.destination)
    tone.start(at + i * 0.18)
    tone.stop(at + i * 0.18 + 0.55)
  }
}

export function startTimer(input: Pick<Timer, 'label' | 'detail' | 'href' | 'seconds'>) {
  unlockSound()
  commit([
    ...timers,
    { ...input, id: newId(), endsAt: Date.now() + input.seconds * 1000, left: input.seconds, rang: false },
  ])
}
export function pauseTimer(id: string) {
  unlockSound()
  commit(
    timers.map((t) =>
      t.id !== id
        ? t
        : t.endsAt === null
          ? { ...t, endsAt: Date.now() + t.left * 1000 }
          : { ...t, left: secondsLeft(t, Date.now()), endsAt: null },
    ),
  )
}
/** 再加一分钟；已经响了的从现在重新算 */
export function extendTimer(id: string, seconds = 60) {
  unlockSound()
  commit(
    timers.map((t) => {
      if (t.id !== id) return t
      if (t.endsAt === null) return { ...t, left: t.left + seconds, seconds: t.seconds + seconds }
      const base = Math.max(t.endsAt, Date.now())
      return { ...t, endsAt: base + seconds * 1000, seconds: t.rang ? seconds : t.seconds + seconds, rang: false }
    }),
  )
}
export function stopTimer(id: string) {
  commit(timers.filter((t) => t.id !== id))
}

export const secondsLeft = (t: Timer, at: number) => (t.endsAt === null ? t.left : Math.ceil((t.endsAt - at) / 1000))

export function useTimers() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      watch()
      return () => {
        listeners.delete(fn)
      }
    },
    () => snapshot,
  )
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tick()
})
