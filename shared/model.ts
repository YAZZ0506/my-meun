import { z } from 'zod'
import { PLATFORM_KEYS, platformFor } from './sources.ts'

/** 旧页面保存菜谱时会丢掉组合来源，沿用版本检查让它先刷新。 */
export const PROTOCOL = 3

export const PEOPLE = ['m-miao', 'm-wang'] as const
export type Person = (typeof PEOPLE)[number]
export const DEFAULT_NAMES: Record<Person, string> = { 'm-miao': '喵喵', 'm-wang': '汪汪' }
export const AVATARS = ['cat-orange', 'cat-tuxedo', 'cat-blue', 'dog-shiba', 'dog-corgi', 'dog-choco'] as const
export const DEFAULT_AVATARS: Record<Person, (typeof AVATARS)[number]> = {
  'm-miao': 'cat-orange',
  'm-wang': 'dog-shiba',
}

/** 「加餐」是旧版的说法，留着给以前的记录用 */
export const PERIODS = ['早餐', '午餐', '下午茶', '晚餐', '宵夜', '加餐'] as const
export type Period = (typeof PERIODS)[number]
export const PLACES = ['home', 'out', 'takeout'] as const
export type Place = (typeof PLACES)[number]
export const COURSES = ['meat', 'sea', 'veg', 'cold', 'soup', 'staple', 'sweet', 'drink'] as const
export type Course = (typeof COURSES)[number]
export const AISLE_KEYS = ['veg', 'fruit', 'meat', 'sea', 'egg', 'staple', 'sauce', 'treat', 'other'] as const
export type Aisle = (typeof AISLE_KEYS)[number]

export const MAX_PHOTO_BYTES = 12 * 1024 * 1024
export const MAX_THUMB_BYTES = 1024 * 1024
export const MAX_DOC_BYTES = 256 * 1024
export const BATCH_SIZE = 40
export const ID_PATTERN = /^[a-f0-9]{32}$/

const id = z.string().regex(ID_PATTERN)
const person = z.enum(PEOPLE)
const minute = z.iso.datetime({ local: true, precision: -1 }).refine((v) => v.length === 16)
const base = {
  id,
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  deleted: z.union([z.literal(0), z.literal(1)]),
}
const name = z.string().trim().min(1, '请填菜名').max(80, '菜名最多 80 个字')
const photos = z.array(id)

// 只有组合新增的行才记录来源；预先手动加的行不归任何组合所有。
const bundleIds = z.array(z.string().min(1).max(80)).optional()
const ingredient = z.object({ name: z.string().min(1), amount: z.string(), group: z.string(), bundleIds })
const step = z.object({ id, text: z.string(), photos })
/** 一种做法：同一道菜可以有「妈妈的」「小红书的」好几种 */
const source = z
  .object({
    id,
    platform: z.enum(PLATFORM_KEYS),
    label: z.string().max(80, '来源名称最多 80 个字'),
    url: z.string().max(4096, '原帖链接太长'),
    servings: z.number().int().min(1).max(20),
    /** 总时长（分钟），0 是没填 */
    minutes: z.number().int().min(0).max(6000),
    ingredients: z.array(ingredient),
    steps: z.array(step),
    tips: z.string(),
    screens: photos,
  })
  .refine((s) => !s.url || platformFor(s.url) === s.platform, '请检查原帖链接')

const member = z.object({
  ...base,
  kind: z.literal('member'),
  id: person,
  name: z.string().trim().min(1, '昵称不能为空').max(16, '昵称最多 16 个字'),
  avatar: z.enum(AVATARS),
})

const recipe = z.object({
  ...base,
  kind: z.literal('recipe'),
  name,
  photos,
  tags: z.array(z.string().min(1).max(24, '单个标签最多 24 个字')),
  wanted: z.boolean(),
  /** 空着就按菜名和食材猜 */
  course: z.enum(['', ...COURSES]),
  sources: z.array(source).min(1, '请保留至少一种做法'),
})

const meal = z.object({
  ...base,
  kind: z.literal('meal'),
  at: minute,
  period: z.enum(PERIODS),
  photos,
  note: z.string(),
  place: z.enum(PLACES),
  /** 店名 */
  spot: z.string().max(80, '店名最多 80 个字'),
  /** 在外面点的菜 */
  orders: z.array(z.string().min(1).max(80)),
})

// 一道菜独立同步。餐桌和菜谱共用同一条记录，改菜谱不改变那天选用的做法。
const cook = z.object({
  ...base,
  kind: z.literal('cook'),
  mealId: id,
  recipeId: id,
  recipeName: name,
  source,
  at: minute,
  chefs: z
    .array(person)
    .min(1)
    .max(2)
    .refine((ids) => new Set(ids).size === ids.length),
  photos,
  extra: z.string(),
  nextTime: z.string(),
})

// 每人对一道菜（或一顿饭）打的分。一人一条：两个人在饭桌上同时打分也不会互相盖掉。
const taste = z.object({
  ...base,
  kind: z.literal('taste'),
  mealId: id,
  /** 打分的对象：某道菜（cook）或整顿饭（meal） */
  target: id,
  person,
  score: z.number().int().min(0).max(5),
  text: z.string().max(500, '最多 500 个字'),
})

/** 排进某一天菜单的菜；没存过菜谱的只写名字 */
const plan = z.object({
  ...base,
  kind: z.literal('plan'),
  date: z.iso.date(),
  recipeId: z.union([id, z.literal('')]),
  name,
  by: person,
  note: z.string().max(200),
})

/** 买菜清单里的一样东西 */
const item = z.object({
  ...base,
  kind: z.literal('item'),
  name: z.string().trim().min(1, '写一下要买什么').max(80),
  amount: z.string().max(80),
  /** 哪道菜要用 */
  from: z.string().max(200),
  by: person,
  done: z.boolean(),
  bundleIds,
})

// 每个自定义食材、组合都是独立的同步记录。选入菜谱或清单时复制当时的名字和用量。
const libraryName = z.string().trim().min(1, '请填写名称').max(80, '名称最多 80 个字')
const portion = z.object({ name: libraryName, amount: z.string().trim().max(80, '用量最多 80 个字') })
const customFood = portion.extend({ ...base, kind: z.literal('food'), aisle: z.enum(AISLE_KEYS) })
const customBundle = z.object({
  ...base,
  kind: z.literal('bundle'),
  name: libraryName,
  items: z
    .array(portion)
    .min(1, '请至少选一种食材')
    .refine((list) => new Set(list.map((i) => i.name)).size === list.length, '组合里有重名的食材'),
})

export const documentSchema = z
  .discriminatedUnion('kind', [member, recipe, meal, cook, taste, plan, item, customFood, customBundle])
  .refine(
    (doc) => new TextEncoder().encode(JSON.stringify(doc)).byteLength <= MAX_DOC_BYTES,
    '单条记录超过 256 KB，请精简文字或分成不同菜谱',
  )
export type KitchenDoc = z.infer<typeof documentSchema>
export type Member = z.infer<typeof member>
export type Ingredient = z.infer<typeof ingredient>
export type Step = z.infer<typeof step>
export type Source = z.infer<typeof source>
export type Recipe = z.infer<typeof recipe>
export type Meal = z.infer<typeof meal>
export type Cook = z.infer<typeof cook>
export type Taste = z.infer<typeof taste>
export type Plan = z.infer<typeof plan>
export type Item = z.infer<typeof item>
export type CustomFood = z.infer<typeof customFood>
export type CustomBundle = z.infer<typeof customBundle>

export const syncRequest = z.object({
  v: z.literal(PROTOCOL),
  serverId: z.string().nullable(),
  since: z.number().int().nonnegative(),
  changes: z.array(documentSchema).max(BATCH_SIZE),
})
export type Push = z.infer<typeof syncRequest>
export interface Pull {
  serverId: string
  cursor: number
  changes: KitchenDoc[]
  more: boolean
  reset: boolean
}

const sourcePhotos = (s: Source) => [...s.screens, ...s.steps.flatMap((x) => x.photos)]

export function photoIds(doc: KitchenDoc): string[] {
  if (doc.deleted) return []
  switch (doc.kind) {
    case 'recipe':
      return [...doc.photos, ...doc.sources.flatMap(sourcePhotos)]
    case 'cook':
      return [...doc.photos, ...sourcePhotos(doc.source)]
    case 'meal':
      return doc.photos
    default:
      return []
  }
}
