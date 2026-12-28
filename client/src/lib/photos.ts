// 照片：在手机上压成 JPEG，另存一张缩略图。iPhone 的 HEIC 由 Safari 自己解码，所以统一走 <img> → canvas。
import dayjs from 'dayjs'
import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'
import { MAX_PHOTO_BYTES, MAX_THUMB_BYTES } from '@shared/model'
import { api, messageOf, photoUrl } from './api'
import { db, type Photo } from './db'
import { newId } from './kitchen'

const THUMB_EDGE = 640

function toJpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        // iOS 的画布内存很紧，用完马上还
        canvas.width = canvas.height = 1
        if (blob) resolve(blob)
        else reject(new Error('照片处理失败，换一张试试'))
      },
      'image/jpeg',
      quality,
    ),
  )
}

export interface Area {
  x: number
  y: number
  width: number
  height: number
}

/** 把图（或图里的一块）画成长边不超过 edge 的 JPEG，turns 是顺时针转几个 90° */
function render(image: HTMLImageElement, edge: number, quality: number, area?: Area, turns = 0) {
  const from = area ?? { x: 0, y: 0, width: image.naturalWidth, height: image.naturalHeight }
  const scale = Math.min(1, edge / Math.max(from.width, from.height))
  const w = Math.max(1, Math.round(from.width * scale))
  const h = Math.max(1, Math.round(from.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = turns % 2 ? h : w
  canvas.height = turns % 2 ? w : h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('手机暂时处理不了图片')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((turns * Math.PI) / 2)
  ctx.drawImage(image, from.x, from.y, from.width, from.height, -w / 2, -h / 2, w, h)
  return toJpeg(canvas, quality)
}

export async function openImage(blob: Blob, name = ''): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = URL.createObjectURL(blob)
  try {
    await image.decode()
    return image
  } catch {
    throw new Error(name ? `打不开图片「${name}」` : '打不开这张图片')
  } finally {
    // decode 完图片已经在内存里了；晚一点再收回地址，免得 Safari 还没画完
    setTimeout(() => URL.revokeObjectURL(image.src), 2000)
  }
}

/** 截图里的小字要认，保留得大一些 */
async function pack(image: HTMLImageElement, screen = false, area?: Area, turns = 0): Promise<Photo> {
  const full = await render(image, screen ? 4096 : 2048, screen ? 0.92 : 0.86, area, turns)
  const thumb = await render(image, THUMB_EDGE, 0.8, area, turns)
  if (full.size > MAX_PHOTO_BYTES || thumb.size > MAX_THUMB_BYTES) throw new Error('这张照片太大了，换一张试试')
  return { id: newId(), full, thumb, state: 'upload' }
}

export const importPhoto = async (file: File, screen = false) => pack(await openImage(file, file.name), screen)
export const cropPhoto = (image: HTMLImageElement, area: Area, turns: number) => pack(image, false, area, turns)

/** 照片是什么时候拍的；补记以前的饭时靠它填时间 */
export async function takenAt(file: Blob): Promise<dayjs.Dayjs | null> {
  try {
    const { default: exifr } = await import('exifr')
    const meta = await exifr.parse(file, ['DateTimeOriginal', 'CreateDate'])
    const when: unknown = meta?.DateTimeOriginal ?? meta?.CreateDate
    const time = when instanceof Date ? dayjs(when) : null
    return time?.isValid() && time.isBefore(dayjs().add(1, 'day')) ? time : null
  } catch {
    return null
  }
}

// —— 显示 ——
// 照片编号对应的内容永远不变，所以地址可以按编号缓存：切换页面时图片立刻就在，不会先白一下。
const urls = new Map<string, string>()
const MAX_URLS = 400

export function urlOf(key: string, blob: Blob): string {
  const known = urls.get(key)
  if (known) {
    urls.delete(key)
    urls.set(key, known)
    return known
  }
  const url = URL.createObjectURL(blob)
  urls.set(key, url)
  if (urls.size > MAX_URLS) {
    const [oldest, stale] = urls.entries().next().value!
    urls.delete(oldest)
    URL.revokeObjectURL(stale)
  }
  return url
}

/** 缩略图：本机有就用本机的；还没下载好时先从 Mac 上看，两边都没有返回空 */
export function useThumb(id: string | undefined, draft?: Photo): string | undefined {
  const key = id ?? ''
  const ready = urls.get(key) ?? (draft?.thumb && id ? urlOf(key, draft.thumb) : undefined)
  const [found, setFound] = useState<{ id: string; url: string }>()
  useEffect(() => {
    if (!id || ready) return
    const sub = liveQuery(() => db.photos.get(id)).subscribe((photo) => {
      if (photo?.thumb) {
        setFound({ id, url: urlOf(id, photo.thumb) })
        sub.unsubscribe()
      } else setFound({ id, url: photoUrl(id, true) })
    })
    return () => sub.unsubscribe()
  }, [id, ready])
  return ready ?? (found?.id === id ? found?.url : undefined)
}

const fetching = new Map<string, Promise<Blob>>()

async function fetchOriginal(id: string): Promise<Blob> {
  const full = await api.photo(id, false)
  if (!full) throw new Error('另一部手机还没传完这张照片，稍后再看')
  await db.photos.update(id, { full })
  return full
}

/** 原图：看过一次就存进手机，出门也能看。几处同时要同一张时只取一次 */
export async function original(id: string, draft?: Photo): Promise<Blob> {
  const stored = draft ?? (await db.photos.get(id))
  if (stored?.full) return stored.full
  const running = fetching.get(id) ?? fetchOriginal(id).finally(() => fetching.delete(id))
  fetching.set(id, running)
  return running
}

export function useOriginal(id: string, draft?: Photo): { url?: string; error?: string } {
  const [state, setState] = useState<{ id: string; url?: string; error?: string }>({ id })
  useEffect(() => {
    let active = true
    original(id, draft).then(
      (blob) => active && setState({ id, url: urlOf(`${id}:full`, blob) }),
      (e) => active && setState({ id, error: messageOf(e) }),
    )
    return () => {
      active = false
    }
  }, [id, draft])
  return state.id === id ? state : {}
}

/** 存到相册：iPhone 上弹系统分享菜单，选「存储图像」 */
export async function sharePhoto(blob: Blob, name = '喵汪厨房.jpg') {
  const file = new File([blob], name, { type: blob.type || 'image/jpeg' })
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] }).catch(() => {})
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
