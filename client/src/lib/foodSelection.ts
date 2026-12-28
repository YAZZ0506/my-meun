import type { NamedAmount } from '@shared/amounts'
import type { CustomBundle, Ingredient } from '@shared/model'

export type Picked = Pick<Ingredient, 'name' | 'amount' | 'bundleIds'>
export type FoodPick = NamedAmount | Pick<CustomBundle, 'id' | 'items'>

/** 菜谱和买菜清单共用的选择规则。未变的行保持原引用，买菜时只需同步有变化的那几行。 */
export function pickFoods<T extends Picked>(rows: T[], pick: FoodPick, create: (food: Picked) => T): T[] {
  if (!('items' in pick)) {
    const { name, amount } = pick
    if (rows.some((row) => row.name === name)) return rows.filter((row) => row.name !== name)
    return [...rows, create({ name, amount })]
  }

  if (rows.some((row) => row.bundleIds?.includes(pick.id))) {
    return rows.flatMap((row) => {
      if (!row.bundleIds?.includes(pick.id)) return [row]
      const bundleIds = row.bundleIds.filter((id) => id !== pick.id)
      return bundleIds.length ? [{ ...row, bundleIds }] : []
    })
  }

  const missing = new Map(pick.items.map((item) => [item.name, item]))
  const next = rows.map((row) => {
    // 手动选的、导入的、原先的同名食材都不动；多个组合共用的只记一份用量。
    if (!missing.delete(row.name) || !row.bundleIds) return row
    return { ...row, bundleIds: [...row.bundleIds, pick.id] }
  })
  for (const { name, amount } of missing.values()) next.push(create({ name, amount, bundleIds: [pick.id] }))
  return next
}
