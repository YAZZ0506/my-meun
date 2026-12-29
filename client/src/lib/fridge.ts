import type { Ideas } from '@shared/advice'
import { foodOf } from './foods'
import { type Kitchen, newIngredient, newRecipe, newStep } from './kitchen'

// 只合并确切别名，不能把「番茄炒蛋」这样的剩菜当作生鸡蛋。
function foodKey(k: Kitchen, name: string) {
  if (k.foodByName.has(name)) return name
  const food = foodOf(name)
  if (food && (food.aliases.includes(name) || food.en.toLowerCase() === name.toLowerCase())) return food.name
  return name
}

export function pantry(k: Kitchen, text: string) {
  const names = text
    .split(/[、,，;；\n]/)
    .map((n) => n.trim())
    .filter(Boolean)
  return [...new Set(names.map((name) => foodKey(k, name)))]
}

export function compareFoods(k: Kitchen, have: Set<string>, ingredients: { name: string }[]) {
  const used: string[] = []
  const missing: string[] = []
  const seen = new Set<string>()
  for (const { name } of ingredients) {
    const key = foodKey(k, name)
    if (seen.has(key) || /^(清水|水)$/.test(key)) continue
    seen.add(key)
    if (have.has(key)) used.push(name)
    else missing.push(name)
  }
  return { used, missing }
}

/** 多个版本分别匹配，不能把不同做法的食材拼成一道菜。 */
export function fridgeMatches(k: Kitchen, have: Set<string>) {
  return k.dishes
    .flatMap((recipe) =>
      recipe.sources.flatMap((source) => {
        const { used, missing } = compareFoods(k, have, source.ingredients)
        return used.length ? [{ recipe, source, used, missing }] : []
      }),
    )
    .sort((a, b) => a.missing.length - b.missing.length || b.used.length - a.used.length)
}

export function ideaRecipe(idea: Ideas['ideas'][number]) {
  const recipe = newRecipe(idea.name)
  const source = recipe.sources[0]
  source.minutes = idea.minutes
  source.ingredients = idea.ingredients.map((i) => newIngredient(i.name, i.amount))
  source.steps = idea.steps.map((text) => newStep(text))
  return { recipe, current: source.id }
}
