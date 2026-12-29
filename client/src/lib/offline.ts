// 出门后点图标能不能打开，全看这部手机存好离线的页面没有。
// iPhone 只给 https 的网页存；http 的在外面连不上 Mac，点开就是一片白，页面自己也没机会解释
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
