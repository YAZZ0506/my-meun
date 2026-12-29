import { z } from 'zod'
import { parseCursorJson } from './advice.ts'
import type { ParsedIngredient, ParsedRecipe } from './recipeText.ts'

const page = z.strictObject({
  text: z.string().trim(),
  title: z.string().trim().max(80),
  servings: z.number().int().min(0).max(20),
  minutes: z.number().int().min(0).max(6000),
  ingredients: z.array(
    z.strictObject({ name: z.string().trim().min(1), amount: z.string().trim(), group: z.string().trim() }),
  ),
  steps: z.array(z.string().trim().min(1)),
  tips: z.string().trim(),
  tags: z.array(z.string().trim().min(1).max(24)),
})

export interface RecipeScan {
  text: string
  recipe: ParsedRecipe
  model: string
}

const withoutCredit = (s: string) =>
  s.replace(/[ \t]*(?:小红书(?:号|ID)?|抖音号|快手号)(?:[ \t:：]*[\w.-]+)?[ \t]*$/gim, '').trim()

/** 原文用于逐张核对。整理结果单独校验，绝不把整段字幕再当食材切一遍。 */
export function readScan(result: string): Omit<RecipeScan, 'model'> {
  const { text, ingredients, steps, title, tips, tags, ...rest } = page.parse(parseCursorJson(result))
  const intro: string[] = []
  const items: ParsedIngredient[] = []
  for (const item of ingredients) {
    const name = withoutCredit(item.name)
    if (!name) continue
    // 误放进食材栏的操作句只留作核对，不让「倒入花菜，放」进入食材库。
    if (/^(?:倒入|加入|放入|淋入|撒入|锅里)|(?:翻炒|炒香|断生|即可)$|[，。；]/.test(name)) {
      intro.push(`${name} ${item.amount}`.trim())
    } else items.push({ ...item, name })
  }
  return {
    text,
    recipe: {
      ...rest,
      title: withoutCredit(title),
      ingredients: items,
      steps: steps.map(withoutCredit).filter(Boolean),
      tips: withoutCredit(tips),
      tags: tags.map(withoutCredit).filter(Boolean),
      intro: intro.join('\n'),
    },
  }
}

/** 按选图顺序合并。同组同名食材有明确用量时不再重复列空用量，不同的用量保留给人核对。 */
export function mergeScans(pages: ParsedRecipe[]): ParsedRecipe {
  const items = new Map<string, Map<string, ParsedIngredient>>()
  for (const item of pages.flatMap((p) => p.ingredients)) {
    const key = JSON.stringify([item.group, item.name])
    const amounts = items.get(key) ?? new Map<string, ParsedIngredient>()
    if (item.amount) amounts.delete('')
    if (item.amount || !amounts.size) amounts.set(item.amount, item)
    items.set(key, amounts)
  }
  return {
    title: pages.find((p) => p.title)?.title ?? '',
    servings: pages.find((p) => p.servings)?.servings ?? 0,
    minutes: pages.find((p) => p.minutes)?.minutes ?? 0,
    ingredients: [...items.values()].flatMap((amounts) => [...amounts.values()]),
    steps: pages.flatMap((p) => p.steps),
    tips: pages
      .map((p) => p.tips)
      .filter(Boolean)
      .join('\n'),
    tags: [...new Set(pages.flatMap((p) => p.tags))],
    intro: pages
      .map((p) => p.intro)
      .filter(Boolean)
      .join('\n'),
  }
}

/** 只有人手动改文字时才重新拆分。预填小标题和步骤编号，避免改一个字又把分镜粘在一起。 */
export function editableScan(recipe: ParsedRecipe) {
  const lines: string[] = []
  if (recipe.title) lines.push(`【${recipe.title}】`)
  if (recipe.servings) lines.push(`${recipe.servings} 人份`)
  if (recipe.minutes) lines.push(`总时长：${recipe.minutes} 分钟`)
  let group: string | undefined
  for (const item of recipe.ingredients) {
    if (item.group !== group) lines.push(item.group || '食材')
    group = item.group
    lines.push(`${item.name} ${item.amount}`.trim())
  }
  if (recipe.steps.length) lines.push('做法', ...recipe.steps.map((s, i) => `${i + 1}. ${s}`))
  if (recipe.tips) lines.push('小贴士', recipe.tips)
  if (recipe.tags.length) lines.push(recipe.tags.map((tag) => `#${tag}`).join(' '))
  return lines.join('\n')
}
