import type { Change, ReviewRequest } from '@shared/advice'
import type { Recipe, Source } from '@shared/model'
import { minutesText } from './cooktext'
import { cooksFor, type Kitchen, newId, newIngredient, newStep } from './kitchen'

/** 步骤序号要和原版一一对应，只配图的步骤保留空文字。 */
export function methodText(s: Source): ReviewRequest['method'] {
  return {
    servings: s.servings,
    minutes: s.minutes,
    ingredients: s.ingredients.map(({ name, amount, group }) => ({ name, amount, group })),
    steps: s.steps.map((step) => step.text),
    tips: s.tips,
  }
}

export function feedbackFor(k: Kitchen, recipe: Recipe, source: Source) {
  return cooksFor(k, recipe).flatMap((cook) => {
    if (cook.source.id !== source.id) return []
    const tastes = (k.tastes.get(cook.id) ?? [])
      .filter((t) => t.mealId === cook.mealId && (t.score || t.text.trim()))
      .map(({ person, score, text }) => ({ person, score, text }))
    if (!cook.extra && !cook.nextTime && !tastes.length) return []
    return [
      {
        at: cook.at,
        feedback: { method: methodText(cook.source), extra: cook.extra, nextTime: cook.nextTime, tastes },
      },
    ]
  })
}

/** 对照里的原文必须来自手机上选中的版本，不采用模型转述。 */
export function describeChange(source: Source, change: Change) {
  switch (change.field) {
    case 'minutes':
      return { label: '总时长', before: minutesText(source.minutes), after: minutesText(change.value) }
    case 'amount': {
      const item = source.ingredients[change.index - 1]
      return { label: [item.group, item.name].filter(Boolean).join(' · '), before: item.amount, after: change.value }
    }
    case 'ingredient':
      return { label: '补充食材', before: '', after: `${change.name} ${change.amount}`.trim() }
    case 'step':
      return { label: `第 ${change.index} 步`, before: source.steps[change.index - 1].text, after: change.value }
    case 'tip':
      return { label: '小贴士', before: source.tips, after: [source.tips, change.value].filter(Boolean).join('\n') }
  }
}

/** 仅对人勾选的项目生成一份待编辑的副本；照片和组合来源都保留。 */
export function revisedRecipe(recipe: Recipe, source: Source, changes: Change[], copy: boolean) {
  const next = structuredClone(source)
  for (const change of changes) {
    switch (change.field) {
      case 'minutes':
        next.minutes = change.value
        break
      case 'amount':
        next.ingredients[change.index - 1].amount = change.value
        break
      case 'ingredient':
        next.ingredients.push(newIngredient(change.name, change.amount))
        break
      case 'step':
        next.steps[change.index - 1].text = change.value
        break
      case 'tip':
        next.tips = describeChange(source, change).after
        break
    }
  }
  if (copy) {
    next.id = newId()
    next.label = '我们家的版本'
    next.platform = 'home'
    next.url = ''
    next.steps = next.steps.map((step) => newStep(step.text, step.photos))
  }
  const sources = copy ? [...recipe.sources, next] : recipe.sources.map((s) => (s.id === source.id ? next : s))
  return { recipe: { ...recipe, sources }, current: next.id }
}
