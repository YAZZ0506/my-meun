import { describe, expect, it } from 'vitest'
import { documentSchema, photoIds, type Recipe } from './model'
import { parseShare, platformFor } from './sources'
import { upgradeDoc } from './upgrade'

const hex = (c: string) => c.repeat(32)
const base = { createdAt: 1, updatedAt: 2, deleted: 0 }
const oldSource = {
  id: hex('a'),
  platform: 'red',
  label: '阿姨的厨房',
  url: 'http://xhslink.com/a/abc',
  ingredients: '番茄 2 个\n鸡蛋 3 个\n调料：盐 少许',
  steps: '番茄切块\n下锅炒 3 分钟',
  screens: [hex('5')],
}

describe('第一版的记录升级', () => {
  it('两大段文字变成一样一样的食材和一步一步的做法，原有内容都在', () => {
    const recipe = upgradeDoc<Recipe>({
      ...base,
      id: hex('1'),
      kind: 'recipe',
      name: '番茄炒蛋',
      photos: [hex('4')],
      tags: ['快手菜'],
      wanted: true,
      sources: [oldSource],
    })
    expect(documentSchema.safeParse(recipe).success).toBe(true)
    expect(recipe.sources[0]).toMatchObject({
      servings: 2,
      minutes: 0,
      ingredients: [
        { name: '番茄', amount: '2 个', group: '' },
        { name: '鸡蛋', amount: '3 个', group: '' },
        { name: '盐', amount: '少许', group: '调料' },
      ],
      label: '阿姨的厨房',
    })
    expect(recipe.sources[0].steps.map((s) => s.text)).toEqual(['番茄切块', '下锅炒 3 分钟'])
    expect(photoIds(recipe)).toEqual([hex('4'), hex('5')])
  })

  it('两边各自升级的结果一样；升级过的再升一次不变', () => {
    const old = {
      ...base,
      id: hex('2'),
      kind: 'cook',
      mealId: hex('3'),
      recipeId: hex('1'),
      recipeName: '番茄炒蛋',
      source: oldSource,
      at: '2026-12-22T18:30',
      chefs: ['m-miao'],
      photos: [],
      extra: '',
      nextTime: '',
    }
    const once = upgradeDoc(old)
    expect(upgradeDoc(old)).toEqual(once)
    expect(upgradeDoc(once)).toEqual(once)
    expect(documentSchema.safeParse(once).success).toBe(true)
  })

  it('空做法、旧的一顿饭和昵称也能升级', () => {
    const empty = upgradeDoc<Recipe>({
      ...base,
      id: hex('1'),
      kind: 'recipe',
      name: '汤',
      photos: [],
      tags: [],
      wanted: false,
      sources: [{ ...oldSource, platform: 'home', url: '', ingredients: '', steps: '' }],
    })
    expect(empty.sources[0]).toMatchObject({ ingredients: [], steps: [] })
    const meal = upgradeDoc({
      ...base,
      id: hex('6'),
      kind: 'meal',
      at: '2026-12-22T18:30',
      period: '加餐',
      photos: [],
      note: '',
    })
    expect(documentSchema.parse(meal)).toMatchObject({ place: 'home', orders: [], spot: '' })
    expect(documentSchema.parse(upgradeDoc({ ...base, id: 'm-wang', kind: 'member', name: '汪' }))).toMatchObject({
      avatar: 'dog-shiba',
    })
  })
})

describe('来源链接', () => {
  it('从整段文案里认出平台、链接和标题', () => {
    expect(parseShare('【红烧肉 - 阿姨的厨房 | 小红书】http://xhslink.com/a/abc?x=1&y=2，复制后打开')).toEqual({
      platform: 'red',
      title: '红烧肉',
      author: '阿姨的厨房',
      url: 'http://xhslink.com/a/abc?x=1&y=2',
    })
    expect(
      parseShare('3.23 复制打开抖音，看看【老王的作品】糖醋排骨的做法 # 美食 https://v.douyin.com/abc_2/ 08/16'),
    ).toEqual({ platform: 'douyin', title: '糖醋排骨', author: '老王', url: 'https://v.douyin.com/abc_2/' })
    expect(parseShare('随手发你 https://xhslink.com/a/b')).toMatchObject({ title: '', author: '' })
    expect(parseShare('https://www.youtube.com/watch?v=abc')?.platform).toBe('youtube')
    expect(parseShare('看看 https://example.com/a 和 https://b23.tv/xyz')?.platform).toBe('bilibili')
    expect(parseShare('没有链接')).toBeNull()
  })

  it('脚本链接和带账号的链接不收；仿冒域名只当普通网页', () => {
    for (const bad of ['javascript:alert(1)', 'https://a@douyin.com', 'http://localhost', 'ftp://a.com/x'])
      expect(platformFor(bad), bad).toBeNull()
    expect(platformFor('https://notdouyin.com')).toBe('web')
    expect(platformFor('https://xhslink.com.example.net')).toBe('web')
    expect(platformFor('https://www.xiaohongshu.com/explore/abc')).toBe('red')
  })
})
