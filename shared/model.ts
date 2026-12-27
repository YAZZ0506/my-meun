import { z } from 'zod'
import { platformFor } from './sources.ts'

export const PEOPLE = ['m-miao', 'm-wang'] as const
export const PERIODS = ['早餐', '午餐', '晚餐', '加餐'] as const
export type Person = (typeof PEOPLE)[number]
export type Period = (typeof PERIODS)[number]
export const DEFAULT_NAMES: Record<Person, string> = { 'm-miao': '喵喵', 'm-wang': '汪汪' }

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
const source = z
  .object({
    id,
    platform: z.enum(['home', 'red', 'douyin']),
    label: z.string().max(80, '来源名称最多 80 个字'),
    url: z.string().max(4096, '原帖链接太长'),
    ingredients: z.string(),
    steps: z.string(),
    screens: photos,
  })
  .refine((s) => !s.url || platformFor(s.url) === s.platform, '请检查小红书或抖音的原帖链接')

const member = z.object({
  ...base,
  kind: z.literal('member'),
  id: person,
  name: z.string().trim().min(1, '昵称不能为空').max(16, '昵称最多 16 个字'),
})

const recipe = z.object({
  ...base,
  kind: z.literal('recipe'),
  name,
  photos,
  tags: z.array(z.string().min(1).max(24, '单个标签最多 24 个字')),
  wanted: z.boolean(),
  sources: z.array(source).min(1, '请保留至少一种做法'),
})

const meal = z.object({
  ...base,
  kind: z.literal('meal'),
  at: minute,
  period: z.enum(PERIODS),
  photos,
  note: z.string(),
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

export const documentSchema = z
  .discriminatedUnion('kind', [member, recipe, meal, cook])
  .refine(
    (doc) => new TextEncoder().encode(JSON.stringify(doc)).byteLength <= MAX_DOC_BYTES,
    '单条记录超过 256 KB，请精简文字或分成不同菜谱',
  )
export type KitchenDoc = z.infer<typeof documentSchema>
export type Recipe = z.infer<typeof recipe>
export type Source = z.infer<typeof source>
export type Meal = z.infer<typeof meal>
export type Cook = z.infer<typeof cook>

export const syncRequest = z.object({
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

export function photoIds(doc: KitchenDoc): string[] {
  if (doc.deleted || doc.kind === 'member') return []
  if (doc.kind === 'recipe') return [...doc.photos, ...doc.sources.flatMap((s) => s.screens)]
  if (doc.kind === 'cook') return [...doc.photos, ...doc.source.screens]
  return doc.photos
}
