import Dexie, { type Table } from 'dexie'
import { documentSchema, photoIds, type KitchenDoc } from '../../shared/model'

export type LocalDoc = KitchenDoc & { dirty: 0 | 1 }
export interface Photo {
  id: string
  state: 'upload' | 'download' | 'ready'
  full?: Blob
  thumb?: Blob
}
export interface Checkpoint {
  id: 'sync'
  serverId: string | null
  cursor: number
  lastSyncAt: number
}

export class KitchenDB extends Dexie {
  docs!: Table<LocalDoc, string>
  photos!: Table<Photo, string>
  info!: Table<Checkpoint, string>

  constructor(name = 'miaowang-kitchen') {
    super(name)
    this.version(1).stores({ docs: 'id, dirty, deleted', photos: 'id, state', info: 'id' })
  }
}

export const db = new KitchenDB()

/** 整桌菜、每道记录及这次选中的图片原子落到手机。取消或移除的图片不入库。 */
export async function saveLocal(database: KitchenDB, changes: KitchenDoc[], images: Photo[] = []) {
  const docs = changes.map((doc) => {
    const result = documentSchema.safeParse({ ...doc, updatedAt: Math.max(doc.updatedAt + 1, Date.now()) })
    if (!result.success) throw new Error(result.error.issues[0].message)
    return { ...result.data, dirty: 1 as const }
  })
  const used = new Set(docs.flatMap(photoIds))
  await database.transaction('rw', database.docs, database.photos, async () => {
    await database.docs.bulkPut(docs)
    const photos = images.filter((p) => used.has(p.id))
    if (photos.length) await database.photos.bulkPut(photos)
  })
}
