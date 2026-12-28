// 选食材：我们常用的、一整套的组合、按货架分的食材库；没有的直接写名字加
import { IconBackspace, IconCheck, IconPlus } from '@tabler/icons-react'
import { useDeferredValue, useMemo, useState } from 'react'
import type { Ingredient } from '@shared/model'
import { Icon } from '@/art/Art'
import type { IconKey } from '@/art/icons'
import { cx } from '@/lib/cx'
import { AISLES, AISLE_KEYS, type Aisle, FOODS, foodOf, iconFor, unitsFor } from '@/lib/foods'
import { BUNDLES } from '@/lib/presets'
import { Sheet } from './Sheet'
import { ChipStrip, SearchField, useHome } from './ui'

type Tab = 'ours' | 'bundle' | Aisle
type Picked = Pick<Ingredient, 'name' | 'amount'> & { group?: string }

/** 以前写过的食材，用得多的在前；自己写的新食材下次也在这里 */
function useOurs(): Picked[] {
  const { k } = useHome()
  return useMemo(() => {
    const seen = new Map<string, { count: number; amount: string }>()
    for (const recipe of k.dishes)
      for (const source of recipe.sources)
        for (const item of source.ingredients) {
          if (item.name.length > 10) continue
          const old = seen.get(item.name)
          seen.set(item.name, { count: (old?.count ?? 0) + 1, amount: old?.amount || item.amount })
        }
    return [...seen]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 60)
      .map(([name, { amount }]) => ({ name, amount }))
  }, [k.dishes])
}

export function FoodPicker({
  taken,
  onAdd,
  onRemove,
  onClose,
  title = '加食材',
}: {
  taken: string[]
  onAdd: (items: Picked[]) => void
  onRemove: (name: string) => void
  onClose: () => void
  title?: string
}) {
  const ours = useOurs()
  const [tab, setTab] = useState<Tab>(ours.length > 7 ? 'ours' : 'veg')
  const [query, setQuery] = useState('')
  const term = useDeferredValue(query.trim())
  const has = new Set(taken)

  const found = useMemo(() => {
    if (!term) return []
    const lower = term.toLowerCase()
    const hit = (f: (typeof FOODS)[number]) =>
      f.name.includes(term) || f.en.toLowerCase().includes(lower) || f.aliases.some((a) => a.includes(term))
    const known = FOODS.filter(hit).map(({ name, amount }) => ({ name, amount }))
    const own = ours.filter((o) => o.name.includes(term) && !known.some((x) => x.name === o.name))
    return [...own, ...known].slice(0, 30)
  }, [term, ours])
  const exact = found.some((f) => f.name === term)

  const toggle = (item: Picked) => (has.has(item.name) ? onRemove(item.name) : onAdd([item]))
  const tile = (item: Picked) => {
    const on = has.has(item.name)
    return (
      <button
        type="button"
        key={item.name}
        aria-pressed={on}
        onClick={() => toggle(item)}
        className={cx(
          'press relative flex min-w-0 flex-col items-center gap-1 rounded-2xl border-[1.5px] px-1 pt-2.5 pb-2',
          on ? 'border-ink bg-butter' : 'border-dash bg-white',
        )}
      >
        <Icon name={iconFor(item.name)} size={36} />
        <span className="w-full truncate text-center text-[13px]">{item.name}</span>
        {on && (
          <span className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-ink text-cream">
            <IconCheck size={13} stroke={3} />
          </span>
        )}
      </button>
    )
  }
  const TABS: { key: Tab; label: string; icon: IconKey }[] = [
    ...(ours.length ? [{ key: 'ours' as const, label: '常用', icon: 'heart' as const }] : []),
    { key: 'bundle', label: '一整套', icon: 'basket' },
    ...AISLE_KEYS.filter((a) => a !== 'other' || title !== '加食材').map((key) => ({
      key,
      label: AISLES[key].label,
      icon: AISLES[key].icon,
    })),
  ]

  return (
    <Sheet
      title={title}
      tall
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-main w-full" onClick={onClose}>
          选好了{taken.length > 0 && ` · 共 ${taken.length} 样`}
        </button>
      }
    >
      <SearchField value={query} onChange={setQuery} placeholder="搜食材，也可以搜英文名" />
      {term ? (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {!exact && (
            <button
              type="button"
              onClick={() => {
                onAdd([{ name: term, amount: foodOf(term)?.amount ?? '' }])
                setQuery('')
              }}
              className="press flex min-w-0 flex-col items-center gap-1 rounded-2xl border-[1.5px] border-dashed border-ink bg-tomato-soft px-1 pt-2.5 pb-2"
            >
              <span className="flex h-9 items-center">
                <IconPlus size={24} />
              </span>
              <span className="w-full truncate text-center text-[13px]">加「{term}」</span>
            </button>
          )}
          {found.map(tile)}
        </div>
      ) : (
        <>
          <ChipStrip className="sticky top-0 z-10 bg-cream py-3" label="食材分类">
            {TABS.map((t) => (
              <button
                type="button"
                key={t.key}
                className="chip"
                aria-pressed={tab === t.key}
                onClick={() => setTab(t.key)}
              >
                <Icon name={t.icon} size={19} />
                {t.label}
              </button>
            ))}
          </ChipStrip>
          {tab === 'bundle' ? (
            <div className="grid gap-2">
              {BUNDLES.map((b) => {
                const rest = b.items.filter((i) => !has.has(i.name))
                return (
                  <button
                    type="button"
                    key={b.name}
                    disabled={!rest.length}
                    onClick={() => onAdd(rest.map((i) => ({ ...i, group: '' })))}
                    className="card press flex items-center gap-3 px-3 py-2.5 text-left disabled:opacity-60"
                  >
                    <Icon name={b.icon} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="text-[15px] font-semibold">{b.name}</span>
                      <span className="ml-2 text-[12px] text-mute">{b.hint}</span>
                      <span className="mt-0.5 line-clamp-2 text-[13px] text-mute">
                        {b.items.map((i) => i.name).join('、')}
                      </span>
                    </span>
                    {rest.length ? (
                      <IconPlus size={21} className="shrink-0" />
                    ) : (
                      <IconCheck size={21} className="shrink-0 text-mint-deep" />
                    )}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {(tab === 'ours' ? ours : FOODS.filter((f) => f.aisle === tab)).map(tile)}
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

const NUMBERS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '½', '0', '.']

/** 改用量：大按钮点数字、点单位，不用切键盘 */
export function AmountSheet({
  name,
  amount,
  onChange,
  onRemove,
  onClose,
  group,
  groups = [],
  onGroup,
}: {
  name: string
  amount: string
  onChange: (amount: string) => void
  onRemove: () => void
  onClose: () => void
  /** 放在哪一组：腌料、料汁…… */
  group?: string
  groups?: string[]
  onGroup?: (group: string) => void
}) {
  const food = foodOf(name)
  const start = amount.match(/^\s*([\d.½¼¾⅓⅔/-]*)\s*(.*)$/)!
  const [number, setNumber] = useState(start[1])
  const [unit, setUnit] = useState(start[2])
  const [fresh, setFresh] = useState(true)
  const units = [...new Set([...(unit && !/适量|少许/.test(unit) ? [unit] : []), ...unitsFor(name)])]
  const put = (n: string, u: string) => {
    setNumber(n)
    setUnit(u)
    onChange([n, u].filter(Boolean).join(' '))
  }
  const press = (key: string) => {
    // 打开后第一下是重新输入，不是接在原来的数字后面
    const base = fresh ? '' : number
    setFresh(false)
    if (key === '½') put(base.includes('½') ? base : `${base}½`, unit || units[0])
    else if (key === '.' && (base.includes('.') || base.includes('½'))) return
    else put((base + key).slice(0, 6), /适量|少许/.test(unit) || !unit ? units[0] : unit)
  }
  return (
    <Sheet
      title={name}
      onClose={onClose}
      footer={
        <div className="flex gap-3">
          <button type="button" className="btn text-tomato-deep" onClick={onRemove}>
            不要了
          </button>
          <button type="button" className="btn btn-main flex-1" onClick={onClose}>
            好
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-3">
        <Icon name={iconFor(name)} size={52} />
        <input
          aria-label={`${name}的用量`}
          className="field num !text-[20px] font-semibold"
          value={amount}
          placeholder="用量，比如 2 个"
          onChange={(e) => {
            const m = e.target.value.match(/^\s*([\d.½¼¾⅓⅔/-]*)\s*(.*)$/)!
            setNumber(m[1])
            setUnit(m[2])
            onChange(e.target.value)
          }}
        />
      </div>
      {food && <p className="mt-1.5 text-[13px] text-mute">超市里叫 {food.en}</p>}
      <ChipStrip className="mt-3" label="单位">
        {['适量', '少许'].map((v) => (
          <button type="button" key={v} className="chip" aria-pressed={amount === v} onClick={() => put('', v)}>
            {v}
          </button>
        ))}
        {units.map((u) => (
          <button
            type="button"
            key={u}
            className="chip"
            aria-pressed={unit === u}
            onClick={() => put(number || '1', u)}
          >
            {u}
          </button>
        ))}
      </ChipStrip>
      <div className="mt-3 grid grid-cols-4 gap-2">
        {[
          ...NUMBERS.slice(0, 3),
          'del',
          ...NUMBERS.slice(3, 6),
          '¼',
          ...NUMBERS.slice(6, 9),
          '¾',
          ...NUMBERS.slice(9),
        ].map((key) =>
          key === 'del' ? (
            <button
              type="button"
              key={key}
              aria-label="删一位"
              className="press flex h-12 items-center justify-center rounded-2xl border-[1.5px] border-dash bg-white"
              onClick={() => {
                setFresh(false)
                put(number.slice(0, -1), unit)
              }}
            >
              <IconBackspace size={22} />
            </button>
          ) : (
            <button
              type="button"
              key={key}
              className="num press h-12 rounded-2xl border-[1.5px] border-dash bg-white text-[19px] font-semibold"
              onClick={() =>
                key === '¼' || key === '¾'
                  ? (setFresh(false), put(`${fresh ? '' : number.replace(/[½¼¾]/g, '')}${key}`, unit || units[0]))
                  : press(key)
              }
            >
              {key}
            </button>
          ),
        )}
      </div>
      {onGroup && (
        <>
          <h3 className="mt-4 mb-2 text-[14px] font-semibold">放在哪一组</h3>
          <div className="flex flex-wrap gap-2">
            {['', ...new Set([...groups.filter(Boolean), '腌料', '调料', '料汁', '蘸料', '配菜'])].map((g) => (
              <button type="button" key={g} className="chip" aria-pressed={group === g} onClick={() => onGroup(g)}>
                {g || '不分组'}
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  )
}
