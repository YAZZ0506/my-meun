// 和屏幕有关的两件事：做菜时别熄屏；键盘弹出来时把底部面板抬上去
import { useEffect } from 'react'

/** 屏幕常亮需要 HTTPS；用不了的时候静悄悄地跳过 */
export function useAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined
    let active = true
    const hold = async () => {
      if (document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (active) lock = next
        else void next.release()
      } catch {
        // 低电量模式下系统会拒绝
      }
    }
    void hold()
    document.addEventListener('visibilitychange', hold)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', hold)
      void lock?.release()
    }
  }, [])
}

/** iPhone 的键盘盖在页面上面，不会把固定在底部的东西顶上去，自己量一下高度 */
export function watchKeyboard() {
  const view = window.visualViewport
  if (!view) return
  const update = () => {
    const hidden = Math.max(0, window.innerHeight - view.height - view.offsetTop)
    document.documentElement.style.setProperty('--keyboard', `${hidden > 80 ? Math.round(hidden) : 0}px`)
  }
  view.addEventListener('resize', update)
  view.addEventListener('scroll', update)
}
