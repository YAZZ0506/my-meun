import {
  CURSOR_TIMEOUT_MS,
  type AdviceRequest,
  type Ideas,
  type Review,
  type ReviewRequest,
  type Timeline,
} from '@shared/advice'
import type { Pull, Push } from '@shared/model'
import type { RecipeScan } from '@shared/scan'
import type { Photo } from './db'

export class LockedError extends Error {}
export class OfflineError extends Error {}
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : '操作失败，请稍后重试')
/** 照片还没下到手机里时，直接从服务器上看 */
export const photoUrl = (id: string, thumb: boolean) => `/api/photos/${id}${thumb ? '?size=thumb' : ''}`

async function request(path: string, body?: BodyInit, timeout = 20_000) {
  let response: Response
  try {
    response = await fetch(`/api/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      body,
      headers: typeof body === 'string' ? { 'Content-Type': 'application/json' } : undefined,
      signal: AbortSignal.timeout(timeout),
    })
  } catch {
    throw new OfflineError('没连上厨房，请检查网络后重试')
  }
  if (response.status === 401 && path !== 'unlock') throw new LockedError('请先输入家庭口令')
  return response
}

async function json<T>(path: string, body?: BodyInit, timeout?: number): Promise<T> {
  const response = await request(path, body, timeout)
  if (!response.headers.get('content-type')?.includes('application/json')) throw new OfflineError('厨房服务未响应')
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}

// 在 CLI 超时之外给上传和回包多留 15 秒。
const AI_TIMEOUT = CURSOR_TIMEOUT_MS + 15_000

export const api = {
  status: () => json<{ unlocked: boolean; lastBackupAt: number }>('status', undefined, 4000),
  unlock: (code: string) => json('unlock', JSON.stringify({ code })),
  sync: (input: Push) => json<Pull>('sync', JSON.stringify(input)),
  backup: () => json<{ at: number }>('backup', '{}', 60_000),
  recognize: (image: Blob) => json<RecipeScan>('ocr', image, AI_TIMEOUT),
  review: (input: ReviewRequest) => json<Review & { model: string }>('ai', JSON.stringify(input), AI_TIMEOUT),
  timeline: (dishes: Extract<AdviceRequest, { task: 'timeline' }>['dishes']) =>
    json<Timeline & { model: string }>('ai', JSON.stringify({ task: 'timeline', dishes }), AI_TIMEOUT),
  fridge: (image: Blob) => json<{ foods: string[]; model: string }>('ai/fridge', image, AI_TIMEOUT),
  ideas: (foods: string[]) =>
    json<Ideas & { model: string }>('ai', JSON.stringify({ task: 'ideas', foods }), AI_TIMEOUT),
  async upload(photo: Photo) {
    const body = new FormData()
    body.set('full', photo.full!, `${photo.id}.jpg`)
    body.set('thumb', photo.thumb!, `${photo.id}.thumb.jpg`)
    await json(`photos/${photo.id}`, body, 45_000)
  },
  async photo(id: string, thumb: boolean) {
    const response = await request(`photos/${id}${thumb ? '?size=thumb' : ''}`)
    if (response.status === 404) return null
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error('照片下载失败')
    return response.blob()
  },
}
