// 离线时能否从图标打开，取决于手机是否已通过 HTTPS 保存好页面。
import { useSyncExternalStore } from 'react'

interface Offline {
  state: 'saving' | 'ready' | 'insecure' | 'failed'
  /** 没存成的原因 */
  reason: string
}

let offline: Offline = { state: window.isSecureContext ? 'saving' : 'insecure', reason: '' }
const listeners = new Set<() => void>()

export function setOffline(state: Offline['state'], reason = '') {
  offline = { state, reason }
  listeners.forEach((fn) => fn())
}
function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
export const useOffline = () => useSyncExternalStore(subscribe, () => offline)
