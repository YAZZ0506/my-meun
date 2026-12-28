// 编辑中的内容随时存一份在手机里。写到一半去小红书抄一句，回来接着写。
import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './api'
import { db, type Photo } from './db'
import { importPhoto } from './photos'

/**
 * 一份正在编辑的内容，加上它新选的照片。
 * `restored` 表示这次打开时接上了上回没写完的。
 */
export function useDraft<T>(key: string, initial: () => T) {
  const [state, setState] = useState<{ value: T; photos: Photo[]; touched: boolean; restored: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const start = useRef(initial)
  const closed = useRef(false)

  useEffect(() => {
    let active = true
    closed.current = false
    void db.drafts.get(key).then((saved) => {
      if (!active) return
      setState(
        saved
          ? { value: saved.data as T, photos: saved.photos, touched: true, restored: true }
          : { value: start.current(), photos: [], touched: false, restored: false },
      )
    })
    return () => {
      active = false
    }
  }, [key])

  const { value, photos, touched } = state ?? {}
  useEffect(() => {
    if (!touched || closed.current) return
    const save = () => {
      if (!closed.current) void db.drafts.put({ id: key, data: value, photos: photos ?? [], savedAt: Date.now() })
    }
    const timer = setTimeout(save, 400)
    // 切到别的 App 时马上存，等不到计时器
    const hide = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [key, value, photos, touched])

  const change = useCallback((next: (value: T) => T) => {
    setState((s) => s && { ...s, value: next(s.value), touched: true })
  }, [])

  const addPhotos = useCallback((added: Photo[]) => {
    setState((s) => s && { ...s, photos: [...s.photos, ...added] })
  }, [])

  /** 选好的文件压缩后放进草稿，返回新照片；有打不开的就跳过并报错 */
  const pick = useCallback(
    async (
      files: File[],
      { screen = false, onError }: { screen?: boolean; onError?: (message: string) => void } = {},
    ) => {
      setBusy(true)
      const added: Photo[] = []
      try {
        for (const file of files) {
          try {
            added.push(await importPhoto(file, screen))
          } catch (e) {
            onError?.(messageOf(e))
          }
        }
        if (added.length) addPhotos(added)
        return added
      } finally {
        setBusy(false)
      }
    },
    [addPhotos],
  )

  /** 保存成功或者放弃：草稿不再需要 */
  const finish = useCallback(async () => {
    closed.current = true
    await db.drafts.delete(key)
  }, [key])

  const restart = useCallback(async () => {
    await db.drafts.delete(key)
    setState({ value: start.current(), photos: [], touched: false, restored: false })
  }, [key])

  return {
    ready: !!state,
    value: state?.value as T,
    photos: state?.photos ?? [],
    touched: !!touched,
    restored: !!state?.restored,
    busy,
    change,
    pick,
    addPhotos,
    finish,
    restart,
  }
}
export type DraftState<T> = ReturnType<typeof useDraft<T>>
