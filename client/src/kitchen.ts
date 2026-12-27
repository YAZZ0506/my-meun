import dayjs from 'dayjs'
import {
  DEFAULT_NAMES,
  type Cook,
  type KitchenDoc,
  type Meal,
  type Period,
  type Person,
  type Recipe,
  type Source,
} from '../../shared/model'
import { PLATFORMS } from '../../shared/sources'

/** iPhone 局域网 HTTP 下也有 getRandomValues，但不一定有 randomUUID。 */
export function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, '0')).join('')
}

export function fresh() {
  return { id: newId(), createdAt: Date.now(), updatedAt: 0, deleted: 0 as const }
}

export function newSource(): Source {
  return { id: newId(), platform: 'home', label: '', url: '', ingredients: '', steps: '', screens: [] }
}

export function newRecipe(name = ''): Recipe {
  return { ...fresh(), kind: 'recipe', name, wanted: false, tags: [], photos: [], sources: [newSource()] }
}

export function newMeal(): Meal {
  const now = dayjs()
  const h = now.hour()
  const period: Period = h < 5 || h >= 22 ? '加餐' : h < 11 ? '早餐' : h < 16 ? '午餐' : '晚餐'
  return { ...fresh(), kind: 'meal', at: now.format('YYYY-MM-DDTHH:mm'), period, photos: [], note: '' }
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

export function sourceName(s: Source) {
  return s.label ? `${PLATFORMS[s.platform]} · ${s.label}` : PLATFORMS[s.platform]
}

export function sourceTab(s: Source, all: Source[]) {
  const same = all.filter((x) => sourceName(x) === sourceName(s))
  return same.length === 1 ? sourceName(s) : `${sourceName(s)} ${same.findIndex((x) => x.id === s.id) + 1}`
}

export function matches(recipe: Recipe, query: string) {
  if (!query.trim()) return true
  const text = [recipe.name, ...recipe.tags, ...recipe.sources.flatMap((s) => [sourceName(s), s.ingredients])]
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

function add(map: Map<string, Cook[]>, key: string, item: Cook) {
  if (!map.has(key)) map.set(key, [])
  map.get(key)!.push(item)
}

export function indexKitchen(rows: KitchenDoc[]) {
  const names = { ...DEFAULT_NAMES }
  const recipes = new Map<string, Recipe>()
  const meals = new Map<string, Meal>()
  const cooks: Cook[] = []
  const byMeal = new Map<string, Cook[]>()
  const byRecipe = new Map<string, Cook[]>()
  for (const row of rows) {
    if (row.deleted) continue
    switch (row.kind) {
      case 'member':
        names[row.id] = row.name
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
    }
  }
  cooks.sort((a, b) => b.at.localeCompare(a.at) || b.createdAt - a.createdAt)
  for (const cook of cooks) {
    if (!meals.has(cook.mealId)) continue
    add(byMeal, cook.mealId, cook)
    add(byRecipe, cook.recipeId, cook)
  }
  const dishes = [...recipes.values()].sort((a, b) => b.updatedAt - a.updatedAt)
  const diary = [...meals.values()].sort((a, b) => b.at.localeCompare(a.at) || b.createdAt - a.createdAt)
  return { names, recipes, meals, byMeal, byRecipe, dishes, diary }
}

export type Kitchen = ReturnType<typeof indexKitchen>
export const cooksFor = (k: Kitchen, recipe: Recipe) => k.byRecipe.get(recipe.id) ?? []
export const coverFor = (r: Recipe, cooks: Cook[]) => r.photos[0] ?? cooks.find((c) => c.photos.length)?.photos[0]
export const chefsText = (k: Kitchen, c: Cook) => c.chefs.map((id) => k.names[id]).join('和')
export const shortDate = (value: string) =>
  dayjs(value).format(value.startsWith(String(dayjs().year())) ? 'M月D日' : 'YYYY年M月D日')
