import dayjs from 'dayjs'
import {
  DEFAULT_AVATARS,
  DEFAULT_NAMES,
  PEOPLE,
  type Cook,
  type CustomBundle,
  type CustomFood,
  type Ingredient,
  type Item,
  type KitchenDoc,
  type Meal,
  type Period,
  type Person,
  type Place,
  type Plan,
  type Recipe,
  type Source,
  type Step,
  type Taste,
} from '@shared/model'
import { PLATFORMS } from '@shared/sources'
import type { IconKey } from '@/art/icons'
import { guessCourse } from './presets'

/** iPhone 局域网 HTTP 下也有 getRandomValues，但不一定有 randomUUID。 */
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('')
}

let lastCreated = 0
/** 一次加好几道菜时，创建时间也要有先后，不然排序会乱 */
export function fresh() {
  lastCreated = Math.max(Date.now(), lastCreated + 1)
  return { id: newId(), createdAt: lastCreated, updatedAt: 0, deleted: 0 as const }
}

export const newStep = (text = '', photos: string[] = []): Step => ({ id: newId(), text, photos })
export const newIngredient = (name = '', amount = '', group = ''): Ingredient => ({ name, amount, group })

export function newSource(): Source {
  return {
    id: newId(),
    platform: 'home',
    label: '',
    url: '',
    servings: 2,
    minutes: 0,
    ingredients: [],
    steps: [],
    tips: '',
    screens: [],
  }
}

export function newRecipe(name = ''): Recipe {
  return { ...fresh(), kind: 'recipe', name, wanted: false, course: '', tags: [], photos: [], sources: [newSource()] }
}

export function periodAt(time: dayjs.Dayjs): Period {
  const h = time.hour() + time.minute() / 60
  if (h < 5 || h >= 21.5) return '宵夜'
  if (h < 10.5) return '早餐'
  if (h < 14.5) return '午餐'
  if (h < 17) return '下午茶'
  return '晚餐'
}

export const minuteOf = (time: dayjs.Dayjs) => time.format('YYYY-MM-DDTHH:mm')

export function newMeal(time = dayjs()): Meal {
  return {
    ...fresh(),
    kind: 'meal',
    at: minuteOf(time),
    period: periodAt(time),
    photos: [],
    note: '',
    place: 'home',
    spot: '',
    orders: [],
  }
}

export function newCook(meal: Meal, recipe: Recipe, me: Person, sourceId?: string): Cook {
  return {
    ...fresh(),
    kind: 'cook',
    recipeId: recipe.id,
    recipeName: recipe.name,
    mealId: meal.id,
    source: recipe.sources.find((s) => s.id === sourceId) ?? recipe.sources[0],
    chefs: [me],
    at: meal.at,
    extra: '',
    nextTime: '',
    photos: [],
  }
}

/** 同一个人对同一道菜只有一条评价：两部手机算出来的编号一样，后写的覆盖先写的 */
export function tasteId(target: string, person: Person) {
  const mask = person === 'm-miao' ? 0x5a : 0xa5
  return (parseInt(target.slice(0, 2), 16) ^ mask).toString(16).padStart(2, '0') + target.slice(2)
}

export function newTaste(target: string, mealId: string, person: Person, before?: Taste): Taste {
  return (
    before ?? { ...fresh(), id: tasteId(target, person), kind: 'taste', mealId, target, person, score: 0, text: '' }
  )
}

export function newPlan(date: string, dish: { id: string; name: string } | string, by: Person): Plan {
  const recipe = typeof dish === 'string' ? { id: '', name: dish } : dish
  return { ...fresh(), kind: 'plan', date, recipeId: recipe.id, name: recipe.name, by, note: '' }
}

export function newItem(name: string, amount: string, by: Person, from = ''): Item {
  return { ...fresh(), kind: 'item', name, amount, from, by, done: false }
}

export function sourceName(s: Source) {
  const { label } = PLATFORMS[s.platform]
  return s.label ? (s.platform === 'home' ? s.label : `${label} · ${s.label}`) : label
}

/** 几种做法重名时加个序号 */
export function sourceTab(s: Source, all: Source[]) {
  const same = all.filter((x) => sourceName(x) === sourceName(s))
  return same.length === 1 ? sourceName(s) : `${sourceName(s)} ${same.findIndex((x) => x.id === s.id) + 1}`
}

export const isBlank = (s: Source) => !s.ingredients.length && !s.steps.length && !s.screens.length && !s.tips && !s.url

export function matches(recipe: Recipe, query: string) {
  if (!query.trim()) return true
  const text = [
    recipe.name,
    ...recipe.tags,
    ...recipe.sources.flatMap((s) => [sourceName(s), ...s.ingredients.map((i) => i.name)]),
  ]
    .join(' ')
    .toLowerCase()
  return query
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word))
}

export function parseTags(tags: string) {
  return Array.from(new Set(tags.split(/[\s,，、#]+/).filter(Boolean)))
}

function push<K, V>(map: Map<K, V[]>, key: K, item: V) {
  const list = map.get(key)
  if (list) list.push(item)
  else map.set(key, [item])
}

export function indexKitchen(rows: KitchenDoc[]) {
  const names = { ...DEFAULT_NAMES }
  const avatars = { ...DEFAULT_AVATARS }
  const recipes = new Map<string, Recipe>()
  const meals = new Map<string, Meal>()
  const cooks: Cook[] = []
  const byMeal = new Map<string, Cook[]>()
  const byRecipe = new Map<string, Cook[]>()
  const tastes = new Map<string, Taste[]>()
  const plans: Plan[] = []
  const items: Item[] = []
  const customFoods: CustomFood[] = []
  const customBundles: CustomBundle[] = []
  for (const row of rows) {
    if (row.deleted) continue
    switch (row.kind) {
      case 'member':
        names[row.id] = row.name
        avatars[row.id] = row.avatar
        break
      case 'recipe':
        recipes.set(row.id, row)
        break
      case 'meal':
        meals.set(row.id, row)
        break
      case 'cook':
        cooks.push(row)
        break
      case 'taste':
        push(tastes, row.target, row)
        break
      case 'plan':
        plans.push(row)
        break
      case 'item':
        items.push(row)
        break
      case 'food':
        customFoods.push(row)
        break
      case 'bundle':
        customBundles.push(row)
        break
    }
  }
  cooks.sort((a, b) => b.at.localeCompare(a.at) || b.createdAt - a.createdAt)
  for (const cook of cooks) {
    if (!meals.has(cook.mealId)) continue
    push(byMeal, cook.mealId, cook)
    push(byRecipe, cook.recipeId, cook)
  }
  for (const list of byMeal.values()) list.sort((a, b) => a.createdAt - b.createdAt)
  const dishes = [...recipes.values()].sort((a, b) => b.createdAt - a.createdAt)
  const diary = [...meals.values()].sort((a, b) => b.at.localeCompare(a.at) || b.createdAt - a.createdAt)
  plans.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  items.sort((a, b) => a.createdAt - b.createdAt)
  customFoods.sort((a, b) => a.createdAt - b.createdAt)
  customBundles.sort((a, b) => a.createdAt - b.createdAt)
  const foodByName = new Map(customFoods.map((food) => [food.name, food]))
  return {
    names,
    avatars,
    recipes,
    meals,
    byMeal,
    byRecipe,
    tastes,
    dishes,
    diary,
    plans,
    items,
    customFoods,
    customBundles,
    foodByName,
  }
}

export type Kitchen = ReturnType<typeof indexKitchen>
export const cooksFor = (k: Kitchen, recipe: Recipe) => k.byRecipe.get(recipe.id) ?? []

/** 这次做的样子：单独给这道菜拍的；那顿只有这一道菜时，整桌的照片拍的就是它 */
export function cookPhotos(k: Kitchen, cook: Cook) {
  if (cook.photos.length) return cook.photos
  return k.byMeal.get(cook.mealId)?.length === 1 ? (k.meals.get(cook.mealId)?.photos ?? []) : []
}

/** 菜谱封面：自己选的 → 最近一次的成品 → 最后一张步骤图 */
export function coverOf(k: Kitchen, recipe: Recipe): string | undefined {
  if (recipe.photos.length) return recipe.photos[0]
  for (const cook of cooksFor(k, recipe)) {
    const [photo] = cookPhotos(k, cook)
    if (photo) return photo
  }
  return recipe.sources.flatMap((s) => s.steps.flatMap((x) => x.photos)).at(-1)
}

export const mainIngredients = (recipe: Recipe) => recipe.sources.find((s) => s.ingredients.length)?.ingredients ?? []
export const courseOf = (recipe: Recipe) => recipe.course || guessCourse(recipe.name, mainIngredients(recipe))
/** 列表上显示的时长：取第一种填了时间的做法 */
export const minutesOf = (recipe: Recipe) => recipe.sources.find((s) => s.minutes)?.minutes ?? 0

export const tasteOf = (k: Kitchen, target: string, person: Person) =>
  k.tastes.get(target)?.find((t) => t.person === person)

/** 某人（或两个人一起）给一道菜打的平均分，没打过是 0 */
export function scoreOf(k: Kitchen, recipe: Recipe, person?: Person) {
  const scores = cooksFor(k, recipe)
    .flatMap((c) => k.tastes.get(c.id) ?? [])
    .filter((t) => t.score && (!person || t.person === person))
    .map((t) => t.score)
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0
}

/** 菜谱改了名，菜单上跟着变；没存菜谱的用当时写的名字 */
export const planName = (k: Kitchen, plan: Plan) => k.recipes.get(plan.recipeId)?.name ?? plan.name

/** 排进菜单的菜，当天做了就算完成 */
export const isCooked = (k: Kitchen, plan: Plan) =>
  !!plan.recipeId && (k.byRecipe.get(plan.recipeId) ?? []).some((c) => c.at.startsWith(plan.date))

export const chefsText = (k: Kitchen, chefs: Person[]) => (chefs.length === PEOPLE.length ? '一起' : k.names[chefs[0]])
export const chefsOf = (dishes: Cook[]) => PEOPLE.filter((id) => dishes.some((c) => c.chefs.includes(id)))

export const today = () => dayjs().format('YYYY-MM-DD')
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
export const weekday = (date: string) => WEEK[dayjs(date).day()]

export const shortDate = (value: string) =>
  dayjs(value).format(value.startsWith(String(dayjs().year())) ? 'M月D日' : 'YYYY年M月D日')

/** 今天、昨天、明天直接说，其余写日期 */
export function dayName(date: string) {
  const diff = dayjs(date).diff(dayjs(today()), 'day')
  if (diff >= -2 && diff <= 2) return ['前天', '昨天', '今天', '明天', '后天'][diff + 2]
  return shortDate(date)
}

/** 后天以后直接说周几 */
export const nearDay = (date: string) => (dayjs(date).diff(dayjs(today()), 'day') <= 2 ? dayName(date) : weekday(date))

/** 离上次多久：3 天前、2 个月前 */
export function ago(value: string) {
  const days = dayjs(today()).diff(dayjs(value.slice(0, 10)), 'day')
  if (days <= 0) return '今天'
  if (days === 1) return '昨天'
  if (days < 14) return `${days} 天前`
  if (days < 60) return `${Math.round(days / 7)} 周前`
  if (days < 365) return `${Math.round(days / 30)} 个月前`
  return `${Math.floor(days / 365)} 年前`
}

export const PERIOD_ICONS: Record<Period, IconKey> = {
  早餐: 'sun',
  午餐: 'rice',
  下午茶: 'tea',
  晚餐: 'pot',
  宵夜: 'moon',
  加餐: 'cookie',
}
export const PLACE_INFO: Record<Place, { label: string; icon: IconKey }> = {
  home: { label: '在家做', icon: 'home' },
  out: { label: '出去吃', icon: 'store' },
  takeout: { label: '外卖', icon: 'scooter' },
}
