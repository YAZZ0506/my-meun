import { expect, it } from 'vitest'
import { parseRecipeText } from './recipeText'
import { editableScan, mergeScans, readScan } from './scan'

const caption = `锅里少油放花菜 盐 大火炒至两面微焦
油热放豆瓣酱 干辣椒 蒜末炒香
倒入花菜，放一勺生抽
一勺蚝油，适量盐鸡精翻炒
把青椒放进去，大火炒断生即可`
const food = (name: string, amount = '', group = '') => ({ name, amount, group })
const page = { text: caption, title: '', servings: 0, minutes: 0, tips: '', tags: [], ingredients: [], steps: [] }

it('Grok 4.6 的进度句与 JSON 连在一起时只去前言，不截正文或接受多个结果', () => {
  const progress = '先读取当前目录的 `input.jpg`，只根据图中文字做转录和整理。'
  const output = JSON.stringify({ ...page, steps: ['放一勺生抽', '翻炒'], tips: '原文有 {括号} 和 [备注]' })
  expect(readScan(progress + output)).toEqual(readScan(output))
  expect(readScan(progress + output).text).toBe(caption)
  expect(() => readScan(progress + output + '额外解释')).toThrow()
  expect(() => readScan(progress + output + output)).toThrow()
  expect(() => readScan(`[${output}]`)).toThrow()
})

it('花菜拼图：保留分镜字幕，食材只取名称和各自用量，四段做法不会拼成一大步', () => {
  const ingredients = [
    food('花菜'),
    food('油', '少许'),
    food('盐', '适量'),
    food('豆瓣酱'),
    food('干辣椒'),
    food('蒜末'),
    food('生抽', '一勺'),
    food('蚝油', '一勺'),
    food('鸡精', '适量'),
    food('青椒'),
  ]
  const steps = [
    '锅里少油，放花菜、盐，大火炒至两面微焦。',
    '油热放豆瓣酱、干辣椒、蒜末炒香。',
    '倒入花菜，放一勺生抽、一勺蚝油、适量盐和鸡精翻炒。',
    '把青椒放进去，大火炒断生即可。',
  ]
  const scan = readScan(
    JSON.stringify({
      ...page,
      ingredients: [
        ...ingredients,
        food('小红书号', '123456789'),
        food('倒入花菜，放', '一勺生抽'),
        food('盐鸡精翻炒', '适量'),
      ],
      steps: [...steps.slice(0, 3), `${steps[3]}小红书`, '小红书号：123456789'],
    }),
  )
  expect(scan.text).toBe(caption)
  const merged = mergeScans([scan.recipe])
  expect(merged).toMatchObject({ title: '', ingredients, steps, minutes: 0, servings: 0 })
  expect(merged.intro).toContain('倒入花菜')
  const editable = editableScan(merged)
  expect(editable).not.toContain('小红书')
  expect(parseRecipeText(editable.replace('青椒', '青椒 1 个'))).toMatchObject({
    ingredients: [...ingredients.slice(0, 9), food('青椒', '1 个')],
    steps,
  })
})

it('同名食材保留分组和不同用量，照片顺序不变，原图未写的时间和人数不能猜', () => {
  const first = readScan(JSON.stringify({ ...page, ingredients: [food('盐'), food('鸡腿', '2 只')], steps: ['划刀'] }))
  const second = readScan(
    JSON.stringify({
      ...page,
      ingredients: [food('盐', '少许'), food('盐', '少许'), food('盐', '2 克'), food('盐', '1 克', '腌料')],
      steps: ['腌制', '入锅'],
    }),
  )
  expect(mergeScans([first.recipe, second.recipe])).toMatchObject({
    ingredients: [food('盐', '少许'), food('盐', '2 克'), food('鸡腿', '2 只'), food('盐', '1 克', '腌料')],
    steps: ['划刀', '腌制', '入锅'],
    minutes: 0,
    servings: 0,
  })
})

it('非结构化输出、错误类型及无关字段不能作为菜谱导入', () => {
  expect(() => readScan(caption)).toThrow()
  expect(() => readScan(JSON.stringify({ ...page, steps: caption }))).toThrow()
  expect(() => readScan(JSON.stringify({ ...page, id: 'arbitrary' }))).toThrow()
})
