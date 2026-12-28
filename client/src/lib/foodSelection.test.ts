import { describe, expect, it } from 'vitest'
import { documentSchema, type Ingredient } from '@shared/model'
import { type FoodPick, pickFoods } from './foodSelection'
import { unitsFor } from './foods'
import { fresh, newIngredient } from './kitchen'
import { BUNDLES } from './presets'

const pick = (rows: Ingredient[], option: FoodPick) => pickFoods(rows, option, (i) => ({ ...i, group: '' }))
const aromatics = { id: 'preset:葱姜蒜', items: BUNDLES.find((b) => b.name === '葱姜蒜')!.items }
const sauce = { id: 'preset:蒜蓉清炒', items: BUNDLES.find((b) => b.name === '蒜蓉清炒')!.items }

describe('一整套', () => {
  it('再次点同一套只撤销新增的，原有的姜、用量和分组不变', () => {
    const before = [newIngredient('姜', '9 片', '腌料'), newIngredient('姜', '半块', '料汁')]
    const added = pick(before, aromatics)
    expect(added.map((i) => i.name)).toEqual(['姜', '姜', '小葱', '蒜'])
    const after = pick(added, aromatics)
    expect(after).toEqual(before)
    expect(after[0]).toBe(before[0])
  })

  it('两套共用的蒜只加一次，取消最后一套时才移除', () => {
    const both = pick(pick([], aromatics), sauce)
    expect(both.filter((i) => i.name === '蒜')).toHaveLength(1)
    for (const [first, second] of [
      [aromatics, sauce],
      [sauce, aromatics],
    ]) {
      const remaining = pick(both, first)
      expect(remaining.map((i) => i.name)).toEqual(second.items.map((i) => i.name))
      expect(pick(remaining, second)).toEqual([])
    }
  })

  it('撤销不影响后来手动重新选中的单品；改过组合后也能撤销添加时的那一套', () => {
    const garlic = newIngredient('蒜', '8 瓣')
    const added = pick([], aromatics)
    const reselected = pick(pick(added, garlic), garlic)
    expect(pick(reselected, { ...aromatics, items: [newIngredient('葱油')] })).toEqual([garlic])
  })
})

it('自定义食材用所属分类的单位，空名称、空组合和重复项不能写进库里', () => {
  const food = { ...fresh(), kind: 'food' as const, name: '自制果酱', amount: '2 小勺', aisle: 'sauce' as const }
  expect(unitsFor(food.name, food).slice(0, 2)).toEqual(['小勺', '大勺'])
  expect(documentSchema.safeParse({ ...food, name: '  ' }).success).toBe(false)
  const bundle = { ...fresh(), name: '家里的蘸碟', kind: 'bundle' }
  expect(documentSchema.safeParse({ ...bundle, items: [] }).success).toBe(false)
  expect(documentSchema.safeParse({ ...bundle, items: [food, food] }).success).toBe(false)
})
