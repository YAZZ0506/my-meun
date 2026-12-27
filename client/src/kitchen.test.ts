import { expect, it } from 'vitest'
import { documentSchema } from '../../shared/model'
import { coverFor, indexKitchen, matches, newCook, newMeal, newRecipe, newSource, parseTags } from './kitchen'

it('不同来源合在一道菜里，做饭记录保留当时选中的食材、步骤和名称', () => {
  const recipe = newRecipe('红烧肉')
  const method = { ...newSource(), label: '少糖版', ingredients: '五花肉', steps: '小火焖 30 分钟' }
  recipe.sources.push(method)
  const dinner = newMeal()
  const first = newCook(dinner, recipe, 'm-miao', method.id)
  const later = { ...newMeal(), at: '2026-11-20T19:00' }
  const second = newCook(later, recipe, 'm-wang')
  first.at = '2026-11-17T18:45'
  first.photos = ['成品']
  second.chefs = ['m-miao', 'm-wang']
  const edited = { ...recipe, name: '家常红烧肉', sources: [{ ...method, steps: '焖 45 分钟' }] }
  const view = indexKitchen([edited, dinner, first, later, second])
  expect(view.byRecipe.get(recipe.id)).toEqual([second, first])
  expect(view.byMeal.get(dinner.id)?.[0]).toMatchObject({ recipeName: '红烧肉', source: method })
  expect(coverFor(edited, [second, first])).toBe('成品')
  expect(documentSchema.safeParse(second).success).toBe(true)
  expect(documentSchema.safeParse({ ...second, chefs: [] }).success).toBe(false)
  expect(documentSchema.safeParse({ ...second, at: '2026-02-30T16:00' }).success).toBe(false)
})

it('删菜谱保留餐桌，删整顿饭后不再展示它的单菜记录', () => {
  const meal = newMeal()
  const dish = newRecipe('排骨')
  const cook = newCook(meal, dish, 'm-wang')
  const diary = indexKitchen([{ ...dish, deleted: 1 }, meal, cook])
  expect(diary.dishes).toHaveLength(0)
  expect(diary.byMeal.get(meal.id)).toEqual([cook])
  const kitchen = indexKitchen([dish, { ...meal, deleted: 1 }, cook])
  expect(kitchen.byRecipe.has(dish.id)).toBe(false)
  expect(kitchen.diary).toHaveLength(0)
})

it('搜索匹配食材、标签和来源；重复标签合并', () => {
  const dish = newRecipe('意面')
  dish.tags = parseTags(' 快手菜、面食，快手菜 #面食')
  dish.sources.push({ ...newSource(), platform: 'red', ingredients: '虾仁' })
  expect(dish.tags).toEqual(['快手菜', '面食'])
  expect(matches(dish, ' 虾仁 小红书 面食')).toBe(true)
  expect(matches(dish, '意面 番茄')).toBe(false)
})
