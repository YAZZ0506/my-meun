import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BATCH_SIZE, PEOPLE, type Push, type Recipe } from '@shared/model'
import { openDb, sync } from '../../../server/store'
import { KitchenDB, saveLocal, type Photo } from './db'
import { indexKitchen, newCook, newId, newMeal, newRecipe, newTaste } from './kitchen'
import { syncData } from './sync'

let a: KitchenDB
let b: KitchenDB
let mac: ReturnType<typeof openDb>

beforeEach(() => {
  a = new KitchenDB(newId())
  b = new KitchenDB(newId())
  mac = openDb(':memory:')
})
afterEach(async () => {
  await Promise.all([a.delete(), b.delete()])
  mac.close()
})

function transport() {
  const images = new Map<string, Photo>()
  return {
    sync: vi.fn(async (request: Push) => sync(mac, request)),
    upload: vi.fn(async (image: Photo) => {
      images.set(image.id, image)
    }),
    photo: vi.fn(async (id: string) => images.get(id)?.thumb ?? null),
  }
}

it('同一顿饭两端各追加一道菜，合到餐桌后仍能分别按菜谱回看', async () => {
  const t = transport()
  const meal = newMeal()
  const r1 = newRecipe('三杯鸡')
  const r2 = newRecipe('清炒芦笋')
  await saveLocal(a, [meal, r1, r2])
  await syncData(a, t)
  await syncData(b, t)
  const c1 = newCook(meal, r1, 'm-miao')
  const c2 = newCook(meal, r2, 'm-wang')
  await saveLocal(a, [c1])
  await saveLocal(b, [c2])
  await syncData(a, t)
  await syncData(b, t)
  await syncData(a, t)
  for (const phone of [a, b]) {
    const view = indexKitchen(await phone.docs.toArray())
    expect(view.byMeal.get(meal.id)).toHaveLength(2)
    expect(view.byRecipe.get(r2.id)?.[0].chefs).toEqual(['m-wang'])
  }
  const saved = (await b.docs.get(c2.id))!
  await saveLocal(b, [{ ...saved, deleted: 1 }])
  await syncData(b, t)
  await syncData(a, t)
  expect(indexKitchen(await a.docs.toArray()).byMeal.get(meal.id)).toHaveLength(1)
})

it('同步期间的新修改不会被旧响应标成已上传', async () => {
  const t = transport()
  const dish = newRecipe('豆花')
  await saveLocal(a, [dish])
  t.sync.mockImplementationOnce(async (input) => {
    const response = sync(mac, input)
    await saveLocal(a, [{ ...dish, updatedAt: input.changes[0].updatedAt, name: '咸豆花' }])
    return response
  })
  await syncData(a, t)
  expect(await a.docs.get(dish.id)).toMatchObject({ name: '咸豆花', dirty: 1 })
  await syncData(a, t)
  await syncData(b, t)
  expect(await b.docs.get(dish.id)).toMatchObject({ name: '咸豆花', dirty: 0 })
})

it('离线分批写入和补拉，替换 Mac 数据库后可从手机补回', async () => {
  const t = transport()
  const batch = Array.from({ length: BATCH_SIZE + 3 }, (_, i) => newRecipe(`家常菜${i}`))
  await saveLocal(a, batch)
  await syncData(a, t)
  expect(t.sync.mock.calls.map(([input]) => input.changes.length)).toEqual([BATCH_SIZE, 3])
  await syncData(b, t)
  expect(await b.docs.count()).toBe(batch.length)
  mac.close()
  mac = openDb(':memory:')
  await syncData(b, t)
  expect(mac.prepare('select count(*) as n from records').get()!.n).toBe(batch.length)
})

it('照片未传完时可先读文字，另一端下次取缩略图，失败只重传待上传项', async () => {
  const t = transport()
  const dish = newRecipe('煎蛋')
  const image: Photo = { id: newId(), full: new Blob(['full']), thumb: new Blob(['small']), state: 'upload' }
  dish.photos = [image.id]
  await saveLocal(a, [dish], [image, { ...image, id: newId() }])
  expect(await a.photos.count()).toBe(1)
  t.upload.mockRejectedValueOnce(new Error('离线'))
  await expect(syncData(a, t)).rejects.toThrow('离线')
  await syncData(b, t)
  expect(await b.docs.get(dish.id)).toMatchObject({ name: '煎蛋' })
  expect(await b.photos.get(image.id)).toMatchObject({ state: 'download' })
  await syncData(a, t)
  await syncData(b, t)
  const downloaded = await b.photos.get(image.id)
  expect(await downloaded?.thumb?.text()).toBe('small')
  expect(downloaded?.full).toBeUndefined()
  expect(downloaded?.state).toBe('ready')
  expect(t.upload).toHaveBeenCalledTimes(2)
})

it('两个人在饭桌上同时打分，谁的都不会丢', async () => {
  const t = transport()
  const meal = newMeal()
  const dish = newRecipe('糖醋排骨')
  const cook = newCook(meal, dish, 'm-miao')
  await saveLocal(a, [meal, dish, cook])
  await syncData(a, t)
  await syncData(b, t)
  await saveLocal(a, [{ ...newTaste(cook.id, meal.id, 'm-miao'), score: 5 }])
  await saveLocal(b, [{ ...newTaste(cook.id, meal.id, 'm-wang'), score: 3 }])
  await syncData(a, t)
  await syncData(b, t)
  await syncData(a, t)
  for (const phone of [a, b]) {
    const tastes = indexKitchen(await phone.docs.toArray()).tastes.get(cook.id)!
    expect(Object.fromEntries(tastes.map((x) => [x.person, x.score]))).toEqual({ [PEOPLE[0]]: 5, [PEOPLE[1]]: 3 })
  }
})

it('手机里和 Mac 上的第一版菜谱，各自升级后内容一致，没传的改动照常传上去', async () => {
  const old = (name: string) => ({
    ...newRecipe(name),
    updatedAt: 5,
    course: undefined,
    sources: [
      {
        id: newId(),
        platform: 'home',
        label: '',
        url: '',
        ingredients: '番茄 2 个\n鸡蛋 3 个',
        steps: '番茄切块\n下锅炒',
        screens: [],
      },
    ],
  })
  const synced = old('番茄炒蛋')
  const offline = old('没传完的菜')
  mac
    .prepare('insert into records (id, updated_at, version, data) values (?, ?, 1, ?)')
    .run(synced.id, 5, JSON.stringify(synced))

  const name = newId()
  const before = new Dexie(name)
  before.version(1).stores({ docs: 'id, dirty, deleted', photos: 'id, state', info: 'id' })
  await before.table('docs').bulkPut([
    { ...synced, dirty: 0 },
    { ...offline, dirty: 1 },
  ])
  before.close()

  const phone = new KitchenDB(name)
  const t = transport()
  expect(await phone.docs.get(synced.id)).toMatchObject({
    dirty: 0,
    course: '',
    sources: [
      {
        servings: 2,
        ingredients: [{ name: '番茄', amount: '2 个' }, { name: '鸡蛋' }],
        steps: [{ text: '番茄切块' }, { text: '下锅炒' }],
      },
    ],
  })
  expect(await phone.docs.get(offline.id)).toMatchObject({ dirty: 1 })
  await syncData(phone, t)
  await syncData(b, t)
  for (const id of [synced.id, offline.id]) {
    const [mine, theirs] = [await phone.docs.get(id), await b.docs.get(id)] as Recipe[]
    expect(theirs.sources).toEqual(mine.sources)
  }
  await phone.delete()
})
