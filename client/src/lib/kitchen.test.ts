import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import { documentSchema, type KitchenDoc, MAX_DOC_BYTES } from '@shared/model'
import { groupShots } from './groupShots'
import {
  coverOf,
  courseOf,
  indexKitchen,
  isCooked,
  matches,
  newCook,
  newIngredient,
  newMeal,
  newPlan,
  newRecipe,
  newSource,
  newStep,
  newTaste,
  parseTags,
  periodAt,
  scoreOf,
  tasteId,
} from './kitchen'

it('不同来源合在一道菜里，做饭记录保留当时选中的食材、步骤和名称', () => {
  const recipe = newRecipe('红烧肉')
  const method = {
    ...newSource(),
    label: '少糖版',
    ingredients: [newIngredient('五花肉', '500 克')],
    steps: [newStep('小火焖 30 分钟')],
  }
  recipe.sources.push(method)
  const dinner = newMeal()
  const first = newCook(dinner, recipe, 'm-miao', method.id)
  const later = { ...newMeal(), at: '2026-11-20T19:00' }
  const second = newCook(later, recipe, 'm-wang')
  first.at = '2026-11-17T18:45'
  first.photos = ['成品']
  second.chefs = ['m-miao', 'm-wang']
  const edited = { ...recipe, name: '家常红烧肉', sources: [{ ...method, steps: [newStep('焖 45 分钟')] }] }
  const view = indexKitchen([edited, dinner, first, later, second])
  expect(view.byRecipe.get(recipe.id)).toEqual([second, first])
  expect(view.byMeal.get(dinner.id)?.[0]).toMatchObject({ recipeName: '红烧肉', source: method })
  expect(coverOf(view, edited)).toBe('成品')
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
  dish.sources.push({ ...newSource(), platform: 'red', ingredients: [newIngredient('虾仁')] })
  expect(dish.tags).toEqual(['快手菜', '面食'])
  expect(matches(dish, ' 虾仁 小红书 面食')).toBe(true)
  expect(matches(dish, '意面 番茄')).toBe(false)
})

it('没选封面时用成品照，再没有就用最后一张步骤图', () => {
  const dish = newRecipe('蒸蛋')
  const cover = (...docs: KitchenDoc[]) => coverOf(indexKitchen([dish, ...docs]), dish)
  expect(cover()).toBeUndefined()
  dish.sources[0].steps = [newStep('打蛋', ['一']), newStep('出锅', ['二'])]
  expect(cover()).toBe('二')

  // 整桌只有这一道菜，整桌照拍的就是它；有别的菜时就不能乱认
  const meal = { ...newMeal(), photos: ['整桌'] }
  const cook = newCook(meal, dish, 'm-miao')
  expect(cover(meal, cook)).toBe('整桌')
  expect(cover(meal, cook, newCook(meal, newRecipe('米饭'), 'm-miao'))).toBe('二')

  dish.photos = ['封面']
  expect(cover(meal, cook)).toBe('封面')
})

it('每人对每道菜一条评价：编号固定，两个人的不会撞在一起，平均分分开算', () => {
  const meal = newMeal()
  const dish = newRecipe('蒸鱼')
  const cook = newCook(meal, dish, 'm-miao')
  expect(tasteId(cook.id, 'm-miao')).toBe(tasteId(cook.id, 'm-miao'))
  expect(new Set([cook.id, tasteId(cook.id, 'm-miao'), tasteId(cook.id, 'm-wang')]).size).toBe(3)
  const miao = { ...newTaste(cook.id, meal.id, 'm-miao'), score: 5 }
  const wang = { ...newTaste(cook.id, meal.id, 'm-wang'), score: 2 }
  expect(documentSchema.safeParse(miao).success).toBe(true)
  const k = indexKitchen([meal, dish, cook, miao, wang])
  expect([scoreOf(k, dish), scoreOf(k, dish, 'm-miao'), scoreOf(k, dish, 'm-wang')]).toEqual([3.5, 5, 2])
})

it('菜单上的菜，当天做了才算完成', () => {
  const dish = newRecipe('红烧肉')
  const meal = newMeal(dayjs('2026-12-20T18:30'))
  const cook = newCook(meal, dish, 'm-miao')
  const k = indexKitchen([dish, meal, cook])
  expect(isCooked(k, newPlan('2026-12-20', dish, 'm-wang'))).toBe(true)
  expect(isCooked(k, newPlan('2026-12-21', dish, 'm-wang'))).toBe(false)
  expect(isCooked(k, newPlan('2026-12-20', '点了个外卖', 'm-wang'))).toBe(false)
})

it('自己选的菜式优先，没选就按菜名猜', () => {
  const dish = newRecipe('玉米排骨汤')
  expect(courseOf(dish)).toBe('soup')
  expect(courseOf({ ...dish, course: 'meat' })).toBe('meat')
})

it('单条超过限制时明确报错，不截断做法', () => {
  const recipe = newRecipe('很长的菜谱')
  recipe.sources[0].steps = [newStep('菜'.repeat(MAX_DOC_BYTES / 2))]
  expect(() => documentSchema.parse(recipe)).toThrow('256 KB')
})

describe('时间', () => {
  it.each([
    ['07:30', '早餐'],
    ['12:10', '午餐'],
    ['15:30', '下午茶'],
    ['18:40', '晚餐'],
    ['22:30', '宵夜'],
    ['01:00', '宵夜'],
  ])('%s 是%s', (time, period) => {
    expect(periodAt(dayjs(`2026-12-20T${time}`))).toBe(period)
  })

  it('补记的照片：前后两小时内算一顿，新的在前，没时间的单独一组', () => {
    const groups = groupShots([
      { id: 'a', at: '2026-12-20T18:30' },
      { id: 'b', at: null },
      { id: 'c', at: '2026-12-20T12:00' },
      { id: 'd', at: '2026-12-20T19:50' },
      { id: 'e', at: '2026-12-20T21:20' },
      { id: 'f', at: '2026-12-21T08:00' },
    ])
    expect(groups).toEqual([
      { ids: ['f'], at: '2026-12-21T08:00' },
      { ids: ['a', 'd', 'e'], at: '2026-12-20T18:30' },
      { ids: ['c'], at: '2026-12-20T12:00' },
      { ids: ['b'], at: null },
    ])
  })
})
