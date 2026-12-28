// 轻提示，和「记好啦」的爪印动画
import { IconPawFilled } from '@tabler/icons-react'
import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Mascot } from '@/art/Art'
import type { AvatarId } from '@/art/mascot'

interface Action {
  label: string
  run: () => void
}
interface ToastState {
  id: number
  text: string
  action?: Action
}

let toast: ToastState | null = null
/** 一直留着的提示（有新版本）：别的提示说完之后再回来 */
let pinned: ToastState | null = null
let party: { id: number; avatars: AvatarId[] } | null = null
let seq = 0
let version = 0
const listeners = new Set<() => void>()
const emit = () => {
  version++
  listeners.forEach((l) => l())
}

export function showToast(text: string, action?: Action, ms = action ? 5000 : 2600) {
  const id = ++seq
  toast = { id, text, action }
  emit()
  setTimeout(() => {
    if (toast?.id !== id) return
    toast = pinned
    emit()
  }, ms)
}
export function pinToast(text: string, action: Action) {
  pinned = { id: ++seq, text, action }
  toast ??= pinned
  emit()
}
export function celebrate(...avatars: AvatarId[]) {
  const id = ++seq
  party = { id, avatars }
  emit()
  setTimeout(() => {
    if (party?.id !== id) return
    party = null
    emit()
  }, 1200)
}

const PAWS = Array.from({ length: 10 }, (_, i) => {
  const angle = (i / 10) * Math.PI * 2 + 0.3
  const far = 96 + (i % 3) * 28
  return {
    dx: Math.cos(angle) * far,
    dy: Math.sin(angle) * far - 30,
    rot: (i % 2 ? 1 : -1) * (20 + i * 8),
    delay: (i % 4) * 40,
  }
})
const COLORS = ['#F28B70', '#FFD98A', '#A9D4B2']

export function Toaster() {
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => {
        listeners.delete(l)
      }
    },
    () => version,
  )
  return createPortal(
    <>
      {party && (
        <div key={party.id} className="pointer-events-none fixed inset-0 z-60 flex items-center justify-center">
          <div className="relative flex items-end">
            {party.avatars.map((a, i) => (
              <Mascot
                key={a}
                avatar={a}
                hat
                mood="yum"
                size={92}
                className={i ? 'anim-hop -ml-3 [animation-delay:.08s]' : 'anim-hop'}
              />
            ))}
            {PAWS.map((p, i) => (
              <IconPawFilled
                key={i}
                size={22}
                className="absolute top-1/2 left-1/2 -mt-3 -ml-3"
                style={{
                  color: COLORS[i % 3],
                  ['--dx' as string]: `${p.dx}px`,
                  ['--dy' as string]: `${p.dy}px`,
                  ['--rot' as string]: `${p.rot}deg`,
                  animation: `paw-fly .95s ease-out ${p.delay}ms both`,
                }}
              />
            ))}
          </div>
        </div>
      )}
      <div role="status" aria-live="polite">
        {toast && (
          <div
            key={toast.id}
            className="fixed left-1/2 z-60 flex w-max max-w-[min(440px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 rounded-[18px] bg-ink px-4 py-2.5 text-[14px] text-cream"
            style={{
              bottom: 'calc(98px + env(safe-area-inset-bottom) + var(--keyboard))',
              animation: 'toast-in .22s ease both',
            }}
          >
            <span>{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                className="-my-1 shrink-0 py-1 font-semibold text-butter"
                onClick={() => {
                  const run = toast?.action?.run
                  if (toast === pinned) pinned = null
                  toast = pinned
                  emit()
                  run?.()
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </>,
    document.body,
  )
}
