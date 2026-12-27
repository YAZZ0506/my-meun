import { describe, expect, it } from 'vitest'
import { newRecipe } from '../client/src/kitchen'
import { documentSchema, MAX_DOC_BYTES } from './model'
import { parseShare, platformFor, splitOcr } from './sources'

describe('收藏来源', () => {
  it('从整段文案提取分享链接，保留短链和查询参数', () => {
    expect(parseShare('【红烧肉 - 阿姨的厨房 | 小红书】http://xhslink.com/a/abc?x=1&y=2，复制后打开')).toEqual({
      platform: 'red',
      title: '红烧肉',
      url: 'http://xhslink.com/a/abc?x=1&y=2',
    })
    expect(parseShare('3.23 复制打开抖音，看看【老王的作品】 https://v.douyin.com/abc_2/ 08/16')).toEqual({
      platform: 'douyin',
      title: '',
      url: 'https://v.douyin.com/abc_2/',
    })
    expect(platformFor('https://www.xiaohongshu.com/explore/abc')).toBe('red')
    expect(platformFor('https://www.iesdouyin.com/share/video/234/')).toBe('douyin')
  })

  it('经验菜不允许链接，分享入口不接受仿冒域名或脚本链接', () => {
    for (const value of [
      'javascript:alert(1)',
      'https://notdouyin.com',
      'https://xhslink.com.example.net',
      'https://a@douyin.com',
    ]) {
      expect(platformFor(value)).toBeNull()
      expect(parseShare(value)).toBeNull()
    }
    const recipe = newRecipe('外婆的葱油面')
    expect(documentSchema.safeParse(recipe).success).toBe(true)
    recipe.sources[0].url = 'https://v.douyin.com/a/'
    expect(documentSchema.safeParse(recipe).success).toBe(false)
  })

  it('单条超过限制时明确报错，不截断做法', () => {
    const recipe = newRecipe('很长的菜谱')
    recipe.sources[0].steps = '菜'.repeat(MAX_DOC_BYTES / 2)
    expect(() => documentSchema.parse(recipe)).toThrow('256 KB')
  })
})

describe('截图文字整理', () => {
  it('按食材、调味、步骤分段，保留没法明确归类的行供校对', () => {
    expect(splitOcr('番茄炒蛋\n【食材】鸡蛋 3 个\n番茄 2 个\n调料：酱油\n做法步骤：\n先炒鸡蛋\n小贴士：小火')).toEqual({
      ingredients: '鸡蛋 3 个\n番茄 2 个\n调料：酱油',
      steps: '番茄炒蛋\n先炒鸡蛋\n小贴士：小火',
    })
    expect(splitOcr('开小火收汁\n别忘了关火')).toEqual({ ingredients: '', steps: '开小火收汁\n别忘了关火' })
  })
})
