// 第一版的菜谱只有两大段文字。读到旧记录时在这里补成新的样子，手机和 Mac 用同一套规则，
// 所以两边各自升级出来的结果一样，不需要重新同步一遍。已经是新格式的原样返回。
import { DEFAULT_AVATARS, type KitchenDoc, type Person } from './model.ts'
import { parseIngredients, splitSteps } from './recipeText.ts'

type Raw = Record<string, any>

/** 旧步骤没有编号。用来源的 id 加序号，两边算出来的才会一致 */
const stepId = (sourceId: string, i: number) => sourceId.slice(0, 28) + i.toString(16).padStart(4, '0')

function upgradeSource(s: Raw): Raw {
  return {
    ...s,
    servings: s.servings ?? 2,
    minutes: s.minutes ?? 0,
    tips: s.tips ?? '',
    ingredients: typeof s.ingredients === 'string' ? parseIngredients(s.ingredients) : s.ingredients,
    steps:
      typeof s.steps === 'string'
        ? splitSteps(s.steps).map((text, i) => ({ id: stepId(s.id, i), text, photos: [] }))
        : s.steps,
  }
}

export function upgradeDoc<T extends KitchenDoc = KitchenDoc>(doc: Raw): T {
  switch (doc.kind) {
    case 'member':
      return { ...doc, avatar: doc.avatar ?? DEFAULT_AVATARS[doc.id as Person] } as T
    case 'recipe':
      return { ...doc, course: doc.course ?? '', sources: doc.sources.map(upgradeSource) } as T
    case 'cook':
      return { ...doc, source: upgradeSource(doc.source) } as T
    case 'meal':
      return { ...doc, place: doc.place ?? 'home', spot: doc.spot ?? '', orders: doc.orders ?? [] } as T
    default:
      return doc as T
  }
}
