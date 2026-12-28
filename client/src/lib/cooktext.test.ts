import { describe, expect, it } from 'vitest'
import { clock, ingredientsIn, minutesText, readStep, timersIn } from './cooktext'

describe('步骤里的时间', () => {
  it.each([
    ['小火焖 45 分钟', 2700],
    ['小火焖45分钟', 2700],
    ['炒3-5分钟', 180],
    ['炖 1.5 小时', 5400],
    ['煮 2 个半小时', 9000],
    ['腌半小时', 1800],
    ['腌半个小时', 1800],
    ['炖一个半小时', 5400],
    ['蒸十五分钟', 900],
    ['焯水两三分钟', 120],
    ['静置一刻钟', 900],
    ['煎 30 秒', 30],
    ['bake for 20 minutes', 1200],
    ['转中火8分，翻面', 480],
  ])('%s', (text, seconds) => {
    expect(timersIn(text)).toEqual([expect.objectContaining({ seconds })])
  })

  it('不是时间的不误认；太久的只当文字', () => {
    for (const text of ['煎到七分熟', '8分熟出锅', '三分之一杯水', '切成 3 段', '发酵 24 小时', '分成两份'])
      expect(timersIn(text), text).toEqual([])
  })

  it('一步里有几个时间，前后文字不丢', () => {
    const pieces = readStep('先煎 3 分钟，翻面再煎 2 分钟。')
    expect(pieces.map((p) => p.text).join('')).toBe('先煎 3 分钟，翻面再煎 2 分钟。')
    expect(pieces.filter((p) => p.type === 'timer')).toHaveLength(2)
  })
})

describe('温度换算', () => {
  it.each([
    ['烤箱 180℃ 烤', '355°F'],
    ['180度烤', '355°F'],
    ['180°C', '355°F'],
    ['烤箱 375°F', '190℃'],
    ['350 度预热', '175℃'],
  ])('%s', (text, alt) => {
    expect(readStep(text).find((p) => p.type === 'temp')).toMatchObject({ alt })
  })
  it('角度和人数不是温度', () => {
    expect(readStep('斜切 45 度')).toEqual([{ type: 'text', text: '斜切 45 度' }])
  })
})

it('找出这一步用到的食材', () => {
  const all = [
    { name: '小葱', amount: '2 根', group: '' },
    { name: '鸡腿肉', amount: '500 克', group: '' },
    { name: '生抽', amount: '1 勺', group: '腌料' },
    { name: '食用油', amount: '适量', group: '' },
  ]
  const names = (text: string) => ingredientsIn(text, all).map((i) => i.name)
  expect(names('撒葱花出锅')).toEqual(['小葱'])
  expect(names('加腌料抓匀')).toEqual(['生抽'])
  expect(names('倒一点酱油')).toEqual(['生抽'])
  expect(names('热锅倒油')).toEqual(['食用油'])
  expect(names('大火收汁')).toEqual([])
})

it('时间显示', () => {
  expect([clock(90), clock(3725), clock(0)]).toEqual(['1:30', '1:02:05', '0:00'])
  expect([45, 90, 100, 120, 0].map(minutesText)).toEqual(['45 分钟', '1.5 小时', '1 小时 40 分', '2 小时', ''])
})
