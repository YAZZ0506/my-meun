import { expect, it, vi } from 'vitest'
import { adviceRequest, type Change, CURSOR_TIMEOUT_MS, type Timeline } from '@shared/advice'
import { documentSchema } from '@shared/model'
import { api } from './api'
import { fridgeMatches, ideaRecipe, pantry } from './fridge'
import {
  indexKitchen,
  newCook,
  newId,
  newIngredient,
  newMeal,
  newRecipe,
  newSource,
  newStep,
  newTaste,
} from './kitchen'
import { describeChange, feedbackFor, methodText, revisedRecipe } from './review'
import { kitchenTime, schedule } from './timeline'

it('截图和所有厨房 AI 请求给 CLI 留出 180 秒，手机多等 15 秒，不改变备份超时', async () => {
  expect(CURSOR_TIMEOUT_MS).toBe(180_000)
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({}))
  try {
    const method = methodText(newSource())
    await api.recognize(new Blob())
    await api.review({ task: 'check', name: '蒸蛋', method })
    await api.review({
      task: 'taste',
      name: '蒸蛋',
      method,
      history: [{ method, extra: '', nextTime: '少加盐', tastes: [] }],
    })
    await api.timeline([{ name: '蒸蛋', method }])
    await api.fridge(new Blob())
    await api.ideas(['鸡蛋'])
    await api.backup()
    expect(timeout.mock.calls.map(([ms]) => ms)).toEqual([195_000, 195_000, 195_000, 195_000, 195_000, 195_000, 60_000])
  } finally {
    fetch.mockRestore()
    timeout.mockRestore()
  }
})

it('口味分析只取这一版的单菜反馈和当时的做法，排除整餐、其他版本和已删除的记录', () => {
  const recipe = newRecipe('炒蛋')
  const source = recipe.sources[0]
  source.label = '私人来源'
  source.screens = [newId()]
  source.steps = [newStep('', [newId()]), newStep('炒熟')]
  source.ingredients = [{ ...newIngredient('鸡蛋', '3 个'), bundleIds: ['自定义组合'] }]
  recipe.sources.push(newSource())
  const meal = newMeal()
  const cook = newCook(meal, recipe, 'm-wang')
  cook.source = { ...source, servings: 3, ingredients: [newIngredient('鸡蛋', '4 个')] }
  cook.extra = '加了葱'
  cook.nextTime = '再淡些'
  const other = newCook(meal, recipe, 'm-miao', recipe.sources[1].id)
  other.nextTime = '另一版'
  const k = indexKitchen([
    recipe,
    meal,
    cook,
    other,
    { ...newCook(meal, recipe, 'm-wang'), deleted: 1, extra: '已经删了' },
    { ...newTaste(meal.id, meal.id, 'm-miao'), text: '整顿饭' },
    { ...newTaste(cook.id, meal.id, 'm-miao'), text: '偏咸' },
    { ...newTaste(cook.id, meal.id, 'm-wang'), score: 4 },
    { ...newTaste(other.id, meal.id, 'm-wang'), score: 1 },
  ])
  const history = feedbackFor(k, recipe, source).map((h) => h.feedback)
  const input = adviceRequest.parse({ name: recipe.name, task: 'taste', method: methodText(source), history })
  expect(history).toEqual([
    {
      method: { ...methodText(source), servings: 3, ingredients: [newIngredient('鸡蛋', '4 个')] },
      extra: '加了葱',
      nextTime: '再淡些',
      tastes: [
        { person: 'm-miao', text: '偏咸', score: 0 },
        { person: 'm-wang', text: '', score: 4 },
      ],
    },
  ])
  expect(methodText(source).steps).toEqual(['', '炒熟'])
  expect(JSON.stringify(input)).not.toMatch(/私人来源|自定义组合|整顿饭|另一版|已经删了|[0-9a-f]{32}/)
})

it('逐条变更只针对选中版本；原文、组合来源、步骤图和历史快照不被模型覆盖', () => {
  const recipe = newRecipe('糖醋排骨')
  const source = newSource()
  source.tips = '小火'
  source.steps = [newStep('焖 10 分钟', [newId()])]
  source.ingredients = [{ ...newIngredient('糖', '2 勺', '料汁'), bundleIds: ['糖醋汁'] }]
  recipe.sources.push(source)
  const before = structuredClone(recipe)
  const changes: Change[] = [
    { field: 'amount', index: 1, value: '1 勺' },
    { field: 'minutes', value: 35 },
    { field: 'step', index: 1, value: '焖 30 分钟' },
    { field: 'tip', value: '尝味后再加糖' },
    { field: 'ingredient', name: '醋', amount: '1 勺' },
  ]
  expect(describeChange(source, changes[0])).toEqual({ label: '料汁 · 糖', before: '2 勺', after: '1 勺' })
  const edit = revisedRecipe(recipe, source, changes, false)
  expect(edit.current).toBe(source.id)
  expect(edit.recipe.sources[0]).toEqual(before.sources[0])
  expect(edit.recipe.sources[1]).toEqual({
    ...source,
    minutes: 35,
    steps: [{ ...source.steps[0], text: '焖 30 分钟' }],
    ingredients: [{ ...source.ingredients[0], amount: '1 勺' }, newIngredient('醋', '1 勺')],
    tips: '小火\n尝味后再加糖',
  })
  const copy = revisedRecipe(recipe, source, [changes[0]], true)
  expect(copy.recipe.sources.slice(0, 2)).toEqual(before.sources)
  expect(copy.current).not.toBe(source.id)
  expect(copy.recipe.sources[2]).toMatchObject({ id: copy.current, label: '我们家的版本', minutes: 0, tips: '小火' })
  expect(copy.recipe.sources[2].steps[0].id).not.toBe(source.steps[0].id)
  expect(copy.recipe.sources[2].steps[0].photos).toEqual(source.steps[0].photos)
  expect(documentSchema.safeParse(copy.recipe).success).toBe(true)
  expect(recipe).toEqual(before)
})

it('倒排不让同一口锅、同一人或同一灶眼撞车，调整时间不改变工序', () => {
  const dish = (dish: number, tool: string) => ({ dish, stages: [{ action: '炒熟', minutes: 10, active: true, tool }] })
  const meal = { dishes: [dish(2, '炒锅'), dish(1, '平底锅')] }
  const both = schedule(meal, '19:00', 'm-wang', true, 2)
  expect(both.map((s) => kitchenTime(s.start))).toEqual(['18:50', '18:50'])
  expect(new Set(both.map((s) => s.chef)).size).toBe(2)
  expect(new Set(both.map((s) => s.stove)).size).toBe(2)
  for (const slots of [
    schedule(meal, '19:00', 'm-miao', false, 2),
    schedule(meal, '19:00', 'm-miao', true, 1),
    schedule({ dishes: [dish(2, '炒锅'), dish(1, '炒锅')] }, '19:00', 'm-miao', true, 2),
  ]) {
    expect(slots.map((s) => [s.dish, kitchenTime(s.start), kitchenTime(s.end)])).toEqual([
      [1, '18:40', '18:50'],
      [2, '18:50', '19:00'],
    ])
  }
  expect(kitchenTime(schedule(meal, '00:05', 'm-miao', true, 2)[0].start)).toBe('前一天 23:55')
})

it('自动等待时可以分身，仍占用原锅具；同一道菜的备料和烹饪按顺序连续进行', () => {
  const meal: Timeline = {
    dishes: [
      { dish: 1, stages: [{ action: '煎蛋', minutes: 8, tool: '平底锅', active: true }] },
      {
        dish: 2,
        stages: [
          { action: '淘米', minutes: 2, tool: '无', active: true },
          { action: '煮饭', minutes: 30, tool: '电饭煲', active: false },
        ],
      },
      { dish: 3, stages: [{ action: '煮粥', minutes: 20, tool: '电饭煲', active: false }] },
    ],
  }
  const slots = schedule(meal, '19:00', 'm-miao', false, 1)
  expect(slots.map((s) => [s.action, kitchenTime(s.start), kitchenTime(s.end), s.chef])).toEqual([
    ['煮粥', '18:10', '18:30', undefined],
    ['淘米', '18:28', '18:30', 'm-miao'],
    ['煮饭', '18:30', '19:00', undefined],
    ['煎蛋', '18:52', '19:00', 'm-miao'],
  ])
})

it('冰箱按确切别名去重，按各版本的缺料数排序，不把剩菜当生食材，新建议只生成独立编辑副本', () => {
  const dish = newRecipe('番茄炒蛋')
  dish.sources[0].ingredients = [
    newIngredient('鸡蛋'),
    newIngredient('番茄'),
    newIngredient('葱花'),
    newIngredient('小葱'),
  ]
  dish.sources.push({
    ...newSource(),
    ingredients: [newIngredient('西红柿'), newIngredient('蛋'), newIngredient('清水')],
  })
  const k = indexKitchen([dish, newRecipe('蛋炒饭')])
  const foods = pantry(k, '西红柿，鸡蛋、番茄\n鸡蛋')
  expect(foods).toEqual(['番茄', '鸡蛋'])
  expect(fridgeMatches(k, new Set(foods)).map(({ source, missing }) => [source.id, missing])).toEqual([
    [dish.sources[1].id, []],
    [dish.sources[0].id, ['葱花']],
  ])
  expect(fridgeMatches(k, new Set(pantry(k, '番茄炒蛋')))).toEqual([])
  const idea = ideaRecipe({
    name: '蒸蛋',
    minutes: 12,
    ingredients: [{ name: '鸡蛋', amount: '2 个' }],
    steps: ['蒸熟'],
  })
  expect(idea.recipe.sources[0]).toMatchObject({
    id: idea.current,
    minutes: 12,
    servings: 2,
    steps: [{ text: '蒸熟' }],
  })
  expect(documentSchema.safeParse(idea.recipe).success).toBe(true)
  expect(k.recipes.has(idea.recipe.id)).toBe(false)
})
