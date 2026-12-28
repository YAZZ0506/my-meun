import { useSyncExternalStore } from 'react'
import { BATCH_SIZE, photoIds, PROTOCOL, type KitchenDoc, type Pull } from '@shared/model'
import { api, LockedError, messageOf, OfflineError } from './api'
import { db, saveLocal, type Checkpoint, type KitchenDB, type Photo } from './db'

type Remote = Pick<typeof api, 'sync' | 'upload' | 'photo'>

async function applyPage(database: KitchenDB, sent: KitchenDoc[], page: Pull, checkpoint: Checkpoint) {
  const { docs, photos, info } = database
  await database.transaction('rw', docs, photos, info, async () => {
    if (page.reset) {
      await docs.toCollection().modify({ dirty: 1 })
      await photos.toCollection().modify((photo) => {
        if (photo.full && photo.thumb) photo.state = 'upload'
      })
    } else {
      // 只清掉当时发送的版本。等 Mac 回包期间新编辑的记录还要再推。
      for (const doc of sent) {
        const local = await docs.get(doc.id)
        if (local?.updatedAt === doc.updatedAt) await docs.update(doc.id, { dirty: 0 })
      }
      const needed = new Set<string>()
      for (const doc of page.changes) {
        const local = await docs.get(doc.id)
        if (local?.dirty && local.updatedAt >= doc.updatedAt) continue
        await docs.put({ ...doc, dirty: 0 })
        for (const id of photoIds(doc)) needed.add(id)
      }
      if (needed.size) {
        // 只读索引，避免为了判断是否见过照片加载一整批大图。
        const existing = await photos
          .where('id')
          .anyOf([...needed])
          .primaryKeys()
        for (const id of existing) needed.delete(id)
        await photos.bulkAdd([...needed].map((id) => ({ id, state: 'download' })))
      }
    }
    await info.put(checkpoint)
  })
}

/** 本机有改动才推，拉取按游标分页。照片队列独立，照片没传完时文字仍能先同步。 */
export async function syncData(database: KitchenDB, remote: Remote) {
  let point: Checkpoint = (await database.info.get('sync')) ?? { id: 'sync', serverId: null, cursor: 0, lastSyncAt: 0 }
  for (;;) {
    const dirty = await database.docs.where('dirty').equals(1).limit(BATCH_SIZE).toArray()
    const changes = dirty.map(({ dirty: _dirty, ...doc }) => doc)
    const page = await remote.sync({ v: PROTOCOL, serverId: point.serverId, since: point.cursor, changes })
    point = { ...point, serverId: page.serverId, cursor: page.cursor }
    await applyPage(database, changes, page, point)
    if (!page.reset && !page.more && changes.length < BATCH_SIZE) break
  }
  for (;;) {
    const image = await database.photos.where('state').equals('upload').first()
    if (!image) break
    await remote.upload(image)
    await database.photos.update(image.id, { state: 'ready' })
  }
  // 第一次连上时可能有几百张，四张一起取；最近的菜先有图
  const missing = (await database.photos.where('state').equals('download').primaryKeys()).reverse()
  const take = async () => {
    for (let id = missing.pop(); id; id = missing.pop()) {
      const thumb = await remote.photo(id, true)
      // 另一部手机刚传完文字、还在传照片：保留任务，下次再取。
      if (thumb) await database.photos.update(id, { thumb, state: 'ready' })
    }
  }
  await Promise.all([take(), take(), take(), take()])
  await database.info.update('sync', { lastSyncAt: Date.now() })
}

type Phase = 'checking' | 'syncing' | 'idle' | 'offline' | 'locked' | 'error'
let state: { phase: Phase; lastBackupAt: number; message: string } = {
  phase: 'checking',
  lastBackupAt: 0,
  message: '',
}
const subscribers = new Set<() => void>()
function update(values: Partial<typeof state>) {
  state = { ...state, ...values }
  subscribers.forEach((fn) => fn())
}
function subscribe(fn: () => void) {
  subscribers.add(fn)
  return () => {
    subscribers.delete(fn)
  }
}
export function useSync() {
  return useSyncExternalStore(subscribe, () => state)
}

async function connect() {
  try {
    const status = await api.status()
    if (!status.unlocked) return update({ phase: 'locked', message: '' })
    update({ phase: 'syncing', message: '', lastBackupAt: status.lastBackupAt })
    await syncData(db, api)
    update({ phase: 'idle' })
  } catch (err) {
    const phase = err instanceof LockedError ? 'locked' : err instanceof OfflineError ? 'offline' : 'error'
    update({ phase, message: messageOf(err) })
  }
}

let running: Promise<void> | undefined
let again = false
export function syncNow() {
  if (running) {
    again = true
    return running
  }
  running = connect().finally(() => {
    running = undefined
    if (again) {
      again = false
      void syncNow()
    }
  })
  return running
}

export async function backupNow() {
  await syncNow()
  if (state.phase !== 'idle') throw new Error('请先连上 Mac 完成同步')
  const { at } = await api.backup()
  update({ lastBackupAt: at })
}

let timer: ReturnType<typeof setTimeout>
export async function save(docs: KitchenDoc[], photos?: Photo[]) {
  await saveLocal(db, docs, photos)
  clearTimeout(timer)
  timer = setTimeout(() => void syncNow(), 900)
}

export function startSync() {
  const visible = () => {
    if (document.visibilityState === 'visible') void syncNow()
  }
  window.addEventListener('online', syncNow)
  document.addEventListener('visibilitychange', visible)
  setInterval(visible, 60_000)
  void syncNow()
}
