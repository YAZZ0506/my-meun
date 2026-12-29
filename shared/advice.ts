import { z } from 'zod'
import { PEOPLE } from './model.ts'

export const CURSOR_TIMEOUT_MS = 180_000

/** CLI 有时把「先读取当前目录的 input.jpg…」直接放在 JSON 前面。
 * 只跳过前置说明，从第一个对象或数组开始完整解析，多个结果或尾随文字仍拒绝。
 */
export function parseCursorJson(result: string): unknown {
  const start = result.search(/[\[{]/)
  return JSON.parse(start > 0 ? result.slice(start) : result)
}

// 一次分析的文本，不是可同步的菜谱。没有记录编号、来源链接、照片或组合来源。
const text = z.string().trim().min(1)
const name = text.max(80)
const minutes = z.number().int().min(1).max(6000)
const method = z.strictObject({
  servings: z.number().int().min(1).max(20),
  minutes: minutes.or(z.literal(0)),
  ingredients: z.array(z.strictObject({ name: text, amount: z.string(), group: z.string() })),
  steps: z.array(z.string()),
  tips: z.string(),
})
const feedback = z.strictObject({
  method,
  extra: z.string(),
  nextTime: z.string(),
  tastes: z.array(
    z.strictObject({ person: z.enum(PEOPLE), score: z.number().int().min(0).max(5), text: z.string().max(500) }),
  ),
})
export const adviceRequest = z.discriminatedUnion('task', [
  z.strictObject({ task: z.literal('check'), name, method }),
  z.strictObject({ task: z.literal('taste'), name, method, history: z.array(feedback).min(1) }),
  z.strictObject({
    task: z.literal('timeline'),
    dishes: z.array(z.strictObject({ name, method: method.nullable() })).min(1),
  }),
  z.strictObject({ task: z.literal('ideas'), foods: z.array(name).min(1) }),
])
export type AdviceRequest = z.infer<typeof adviceRequest>
export type ReviewRequest = Extract<AdviceRequest, { task: 'check' | 'taste' }>

// 只接受这些局部建议，序号从 1 开始。不能指定任意字段、删除内容或提交整条记录。
const index = z.number().int().positive()
const change = z.discriminatedUnion('field', [
  z.strictObject({ field: z.literal('minutes'), value: minutes }),
  z.strictObject({ field: z.literal('amount'), index, value: text }),
  z.strictObject({ field: z.literal('ingredient'), name, amount: z.string() }),
  z.strictObject({ field: z.literal('step'), index, value: text }),
  z.strictObject({ field: z.literal('tip'), value: text }),
])
export const reviewResult = z.strictObject({
  summary: text,
  suggestions: z.array(
    z.strictObject({ kind: z.enum(['问题', '待核对', '建议']), reason: text, change: change.nullable() }),
  ),
})
export type Review = z.infer<typeof reviewResult>
export type Change = z.infer<typeof change>

export const STOVE_TOOLS = ['炒锅', '汤锅', '平底锅', '蒸锅', '砂锅', '高压锅']
export const TOOLS = ['无', ...STOVE_TOOLS, '电饭煲', '烤箱', '空气炸锅', '微波炉', '电压力锅']
export const timelineResult = z.strictObject({
  dishes: z.array(
    z.strictObject({
      dish: index,
      stages: z.array(z.strictObject({ action: text, minutes, tool: z.enum(TOOLS), active: z.boolean() })).min(1),
    }),
  ),
})
export type Timeline = z.infer<typeof timelineResult>

export const fridgeResult = z.strictObject({ foods: z.array(name) })
export const ideasResult = z.strictObject({
  ideas: z.array(
    z.strictObject({
      name,
      minutes,
      ingredients: z.array(z.strictObject({ name, amount: text })).min(1),
      steps: z.array(text).min(1),
    }),
  ),
})
export type Ideas = z.infer<typeof ideasResult>
