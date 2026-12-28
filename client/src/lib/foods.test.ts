import { describe, expect, it } from 'vitest'
import { ICONS } from '../art/icons'
import { aisleOf, dishIcons, FOODS, foodOf, iconFor, unitsFor } from './foods'
import { BUNDLES, COURSES, guessCourse, iconForTag, STEP_PHRASES, TAG_GROUPS } from './presets'

describe('食材库', () => {
  it('每样食材的图标都画了，名字不重复，英文名齐全', () => {
    const names = FOODS.map((f) => f.name)
    expect(new Set(names).size).toBe(names.length)
    for (const food of FOODS) {
      expect(ICONS, food.name).toHaveProperty(food.icon)
      expect(food.en, food.name).toBeTruthy()
      expect(food.amount, food.name).toBeTruthy()
    }
    expect(FOODS.length).toBeGreaterThan(200)
  })

  it('预设里的图标都存在，组合里的食材都认得', () => {
    for (const preset of [...TAG_GROUPS.flatMap((g) => g.tags), ...BUNDLES, ...COURSES])
      expect(ICONS, JSON.stringify(preset)).toHaveProperty(preset.icon)
    const tags = TAG_GROUPS.flatMap((g) => g.tags.map((t) => t.name))
    expect(new Set(tags).size).toBe(tags.length)
    for (const bundle of BUNDLES)
      for (const item of bundle.items) {
        expect(foodOf(item.name), `${bundle.name}：${item.name}`).toBeDefined()
        expect(item.amount, `${bundle.name}：${item.name}`).toBeTruthy()
      }
    expect(STEP_PHRASES.length).toBeGreaterThan(8)
  })

  it.each([
    ['西红柿', 'tomato'],
    ['土猪五花肉', 'pork'],
    ['酱油', 'soy'],
    ['花生酱', 'sesame'],
    ['油菜', 'leafy'],
    ['鸡精', 'spice'],
    ['牛奶', 'milk'],
    ['小葱花', 'scallion'],
    ['chicken thighs', 'chicken'],
    ['ground beef', 'mince'],
    ['large eggs', 'egg'],
    ['完全没听过的东西', 'plate'],
  ])('%s → %s', (name, icon) => {
    expect(iconFor(name)).toBe(icon)
  })

  it('按货架分组，单位跟着食材走', () => {
    expect(aisleOf('三文鱼')).toBe('sea')
    expect(aisleOf('老抽')).toBe('sauce')
    expect(aisleOf('不认识')).toBe('other')
    expect(unitsFor('蒜')[0]).toBe('瓣')
    expect(unitsFor('盐')[0]).toBe('大勺')
    expect(unitsFor('五花肉')).toContain('磅')
  })
})

describe('没照片时的封面', () => {
  it.each([
    ['番茄炒蛋', ['tomato', 'egg']],
    ['蒜蓉西兰花', ['broccoli', 'garlic']],
    ['玉米排骨汤', ['corn', 'ribs']],
    ['鱼香肉丝', ['pork']],
    ['可乐鸡翅', ['cola', 'wing']],
    ['麻婆豆腐', ['tofu', 'mince', 'chili']],
    ['巴斯克芝士蛋糕', ['cake']],
    ['牛油果吐司', ['avocado', 'bread']],
    ['红烧肉', ['pork']],
  ])('%s', (name, icons) => {
    expect(dishIcons(name)).toEqual(icons)
  })

  it('菜名看不出来时用食材补，调料不算主料', () => {
    const list = ['生抽', '鸡腿肉', '土豆', '蒜'].map((name) => ({ name }))
    expect(dishIcons('外婆的拿手菜', list)).toEqual(['chicken', 'potato'])
    expect(dishIcons('外婆的拿手菜')).toEqual([])
  })
})

describe('分类和标签', () => {
  it.each([
    ['玉米排骨汤', 'soup'],
    ['番茄牛腩面', 'staple'],
    ['清蒸鲈鱼', 'sea'],
    ['红烧肉', 'meat'],
    ['蒜蓉西兰花', 'veg'],
    ['提拉米苏', 'sweet'],
    ['珍珠奶茶', 'drink'],
    ['凉拌黄瓜', 'cold'],
    ['扬州炒饭', 'staple'],
  ])('%s → %s', (name, course) => {
    expect(guessCourse(name)).toBe(course)
  })

  it('旧标签也能配到图标，配不上就不硬配', () => {
    expect(iconForTag('快手菜')).toBe('flash')
    expect(iconForTag('火锅')).toBe('hotpot')
    expect(iconForTag('外婆教的')).toBeUndefined()
  })
})
