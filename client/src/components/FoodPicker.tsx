// 选食材：我们常用的、一整套的组合、按货架分的食材库；没有的直接写名字加
import { IconBackspace, IconCheck, IconEdit, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { useDeferredValue, useMemo, useState } from 'react'
import type { NamedAmount } from '@shared/amounts'
import type { CustomBundle, CustomFood } from '@shared/model'
import { Icon } from '@/art/Art'
import type { IconKey } from '@/art/icons'
import { messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import { AISLES, AISLE_KEYS, type Aisle, FOODS, foodOf, iconFor, unitsFor } from '@/lib/foods'
import { type FoodPick, type Picked, pickFoods } from '@/lib/foodSelection'
import { fresh } from '@/lib/kitchen'
import { BUNDLES } from '@/lib/presets'
import { save } from '@/lib/sync'
import { Confirm, Sheet } from './Sheet'
import { showToast } from './Toast'
import { ChipStrip, SearchField, useHome } from './ui'

type Tab = 'ours' | 'bundle' | 'custom' | Aisle
type Entry = CustomFood | CustomBundle
const presets = BUNDLES.map((b) => ({ ...b, id: `preset:${b.name}` }))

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
  onPick,
  onClose,
  title = '加食材',
  foodsOnly = false,
}: {
  taken: Picked[]
  onPick: (pick: FoodPick) => void
  onClose: () => void
  title?: string
  foodsOnly?: boolean
}) {
  const { k } = useHome()
  const ours = useOurs()
  const [tab, setTab] = useState<Tab>(ours.length > 7 ? 'ours' : 'veg')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Entry>()
  const term = useDeferredValue(query.trim())
  const has = new Set(taken.map((i) => i.name))
  const selected = new Set(taken.flatMap((i) => i.bundleIds ?? []))
  const shopping = title === '挑要买的'

  const found = useMemo(() => {
    if (!term) return []
    const lower = term.toLowerCase()
    const custom = k.customFoods.filter((f) => f.name.toLowerCase().includes(lower))
    const hit = (f: (typeof FOODS)[number]) =>
      f.name.includes(term) || f.en.toLowerCase().includes(lower) || f.aliases.some((a) => a.includes(term))
    const known = FOODS.filter(hit).map(({ name, amount }) => ({ name, amount }))
    const own = ours.filter(
      (o) => o.name.includes(term) && !k.foodByName.has(o.name) && !known.some((x) => x.name === o.name),
    )
    return [...custom, ...[...own, ...known].slice(0, 30)]
  }, [term, ours, k.customFoods, k.foodByName])
  const exact = found.some((f) => f.name === term)
  const alreadyAdded = !exact && taken.find((i) => i.name === term)

  const tile = (item: NamedAmount) => {
    const on = has.has(item.name)
    const custom = k.foodByName.get(item.name)
    return (
      <button
        type="button"
        key={item.name}
        aria-pressed={on}
        onClick={() => onPick(custom ?? item)}
        className={cx(
          'press relative flex min-w-0 flex-col items-center gap-1 rounded-2xl border-[1.5px] px-1 pt-2.5 pb-2',
          on ? 'border-ink bg-butter' : 'border-dash bg-white',
        )}
      >
        <Icon name={iconFor(item.name, custom)} size={36} />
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
    ...(!foodsOnly ? [{ key: 'bundle' as const, label: '一整套', icon: 'basket' as const }] : []),
    { key: 'custom', label: '自定义', icon: 'star' },
    ...AISLE_KEYS.filter((a) => a !== 'other' || shopping || k.customFoods.some((f) => f.aisle === a)).map((key) => ({
      key,
      label: AISLES[key].label,
      icon: AISLES[key].icon,
    })),
  ]
  const bundleRow = (b: CustomBundle | (typeof presets)[number]) => (
    <LibraryRow
      key={b.id}
      name={b.name}
      icon={'icon' in b ? b.icon : 'basket'}
      hint={'hint' in b ? b.hint : '自定义'}
      detail={b.items.map((i) => i.name).join('、')}
      on={selected.has(b.id)}
      onClick={() => {
        if (!selected.has(b.id) && b.items.every((i) => taken.some((row) => row.name === i.name && !row.bundleIds))) {
          return showToast('这些食材都已单独添加')
        }
        onPick(b)
      }}
      edit={'kind' in b ? () => setEditing(b) : undefined}
    />
  )
  if (editing) return <LibraryEditor initial={editing} onClose={() => setEditing(undefined)} />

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
          {alreadyAdded && tile(alreadyAdded)}
          {!exact && !alreadyAdded && (
            <button
              type="button"
              onClick={() => {
                onPick({ name: term, amount: foodOf(term)?.amount ?? '' })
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
              {k.customBundles.map(bundleRow)}
              {presets.map(bundleRow)}
            </div>
          ) : tab === 'custom' ? (
            <div className="grid gap-2">
              {!foodsOnly && (
                <div className="mb-2 flex gap-2">
                  <button
                    type="button"
                    className="btn btn-butter flex-1 !px-2"
                    onClick={() => setEditing({ ...fresh(), kind: 'food', name: '', amount: '', aisle: 'veg' })}
                  >
                    <IconPlus size={18} />
                    新建食材
                  </button>
                  <button
                    type="button"
                    className="btn btn-butter flex-1 !px-2"
                    onClick={() => setEditing({ ...fresh(), kind: 'bundle', name: '', items: [] })}
                  >
                    <IconPlus size={18} />
                    新建组合
                  </button>
                </div>
              )}
              {!k.customFoods.length && (foodsOnly || !k.customBundles.length) && (
                <p className="pt-4 text-center text-[14px] text-mute">
                  {foodsOnly
                    ? '还没有自定义食材，可以在上面搜名字添加。'
                    : '存下常用食材和搭配，菜谱和买菜时两个人都能选。'}
                </p>
              )}
              {k.customFoods.map((f) => (
                <LibraryRow
                  key={f.id}
                  name={f.name}
                  icon={iconFor(f.name, f)}
                  hint={AISLES[f.aisle].label}
                  detail={f.amount}
                  on={has.has(f.name)}
                  onClick={() => onPick(f)}
                  edit={foodsOnly ? undefined : () => setEditing(f)}
                />
              ))}
              {!foodsOnly && k.customBundles.map(bundleRow)}
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-2">
              {(tab === 'ours'
                ? ours
                : [
                    ...k.customFoods.filter((f) => f.aisle === tab),
                    ...FOODS.filter((f) => f.aisle === tab && (tab !== 'other' || shopping)),
                  ]
              ).map(tile)}
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

function LibraryRow({
  name,
  icon,
  hint,
  detail,
  on,
  onClick,
  edit,
}: {
  name: string
  icon: IconKey
  hint: string
  detail: string
  on: boolean
  onClick: () => void
  edit?: () => void
}) {
  return (
    <div className={cx('card flex min-w-0 items-center', on && '!bg-butter-soft')}>
      <button
        type="button"
        aria-pressed={on}
        onClick={onClick}
        className="press flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left"
      >
        <Icon name={icon} size={38} />
        <span className="min-w-0 flex-1">
          <span className="text-[15px] font-semibold wrap-anywhere">{name}</span>
          <span className="ml-2 text-[12px] text-mute">{hint}</span>
          {detail && <span className="mt-0.5 line-clamp-2 text-[13px] wrap-anywhere text-mute">{detail}</span>}
        </span>
        {on ? <IconCheck size={21} className="shrink-0 text-mint-deep" /> : <IconPlus size={21} className="shrink-0" />}
      </button>
      {edit && (
        <button
          type="button"
          aria-label={`编辑${name}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center border-l border-dash text-mute"
          onClick={edit}
        >
          <IconEdit size={19} />
        </button>
      )}
    </div>
  )
}

function LibraryEditor({ initial, onClose }: { initial: Entry; onClose: () => void }) {
  const { k } = useHome()
  const [entry, setEntry] = useState(initial)
  const [picking, setPicking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving] = useState(false)
  const type = entry.kind === 'food' ? '食材' : '组合'
  const existing = initial.updatedAt !== 0
  const submit = async (remove = false) => {
    if (saving) return
    const name = entry.name.trim()
    if (!remove) {
      const defaults = entry.kind === 'food' ? FOODS : BUNDLES
      const ours = entry.kind === 'food' ? k.customFoods : k.customBundles
      if (defaults.some((r) => r.name === name) || ours.some((r) => r.name === name && r.id !== entry.id)) {
        return showToast(`已经有叫「${name}」的${type}了`)
      }
    }
    setSaving(true)
    try {
      await save([remove ? { ...initial, deleted: 1 } : { ...entry, name }])
      onClose()
    } catch (error) {
      setSaving(false)
      showToast(messageOf(error))
    }
  }
  if (picking && entry.kind === 'bundle') {
    return (
      <FoodPicker
        foodsOnly
        title="挑组合食材"
        taken={entry.items}
        onPick={(pick) => setEntry({ ...entry, items: pickFoods(entry.items, pick, (i) => i) })}
        onClose={() => setPicking(false)}
      />
    )
  }
  return (
    <Sheet
      title={`${existing ? '编辑' : '新建'}${type}`}
      onClose={onClose}
      footer={
        <button
          type="button"
          className="btn btn-main w-full"
          disabled={saving || !entry.name.trim() || (entry.kind === 'bundle' && !entry.items.length)}
          onClick={() => void submit()}
        >
          保存{type}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="text-[14px] font-semibold">
          {type}名称
          <input
            className="field mt-1.5 font-normal"
            maxLength={80}
            value={entry.name}
            aria-label={`${type}名称`}
            placeholder={entry.kind === 'food' ? '比如，外婆的辣酱' : '比如，家常拌面汁'}
            onChange={(e) => setEntry({ ...entry, name: e.target.value })}
          />
        </label>
        {entry.kind === 'food' ? (
          <>
            <label className="text-[14px] font-semibold">
              常用量
              <input
                className="field mt-1.5 font-normal"
                value={entry.amount}
                maxLength={80}
                aria-label="常用量"
                placeholder="比如 2 小勺（选填）"
                onChange={(e) => setEntry({ ...entry, amount: e.target.value })}
              />
            </label>
            <div>
              <h3 className="mb-2 text-[14px] font-semibold">所属分类</h3>
              <div className="flex flex-wrap gap-2" role="group" aria-label="所属分类">
                {AISLE_KEYS.map((a) => (
                  <button
                    type="button"
                    className="chip"
                    key={a}
                    aria-pressed={entry.aisle === a}
                    onClick={() => setEntry({ ...entry, aisle: a })}
                  >
                    <Icon name={AISLES[a].icon} size={19} />
                    {AISLES[a].label}
                  </button>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold">组合食材 · {entry.items.length} 样</h3>
              <button type="button" className="btn btn-small btn-butter" onClick={() => setPicking(true)}>
                <IconPlus size={17} />
                挑食材
              </button>
            </div>
            {entry.items.map((item, i) => (
              <div key={item.name} className="flex items-center gap-2">
                <Icon name={iconFor(item.name, k.foodByName.get(item.name))} size={29} />
                <span className="min-w-0 flex-1 text-[15px] wrap-anywhere">{item.name}</span>
                <input
                  className="field num max-w-[40%]"
                  maxLength={80}
                  value={item.amount}
                  aria-label={`${item.name}的常用量`}
                  placeholder="用量"
                  onChange={(e) =>
                    setEntry({
                      ...entry,
                      items: entry.items.map((r, n) => (n === i ? { ...r, amount: e.target.value } : r)),
                    })
                  }
                />
                <button
                  type="button"
                  aria-label={`去掉${item.name}`}
                  className="flex h-10 w-9 items-center justify-center text-mute"
                  onClick={() => setEntry({ ...entry, items: entry.items.filter((r) => r !== item) })}
                >
                  <IconX size={18} />
                </button>
              </div>
            ))}
          </>
        )}
        {existing && (
          <button
            type="button"
            className="mx-auto flex items-center gap-1.5 py-2 text-[15px] text-tomato-deep"
            disabled={saving}
            onClick={() => setDeleting(true)}
          >
            <IconTrash size={18} />
            删除{type}
          </button>
        )}
      </div>
      {deleting && (
        <Confirm
          title={`删除「${initial.name}」？`}
          body="两个人的自定义库都会移除这一项，已经加入的菜谱和买菜清单不变。"
          action="删除"
          onConfirm={() => void submit(true)}
          onClose={() => setDeleting(false)}
        />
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
  const { k } = useHome()
  const custom = k.foodByName.get(name)
  const food = custom ? undefined : foodOf(name)
  const start = amount.match(/^\s*([\d.½¼¾⅓⅔/-]*)\s*(.*)$/)!
  const [number, setNumber] = useState(start[1])
  const [unit, setUnit] = useState(start[2])
  const [fresh, setFresh] = useState(true)
  // 点单位时只移动选中态。打开时已有的或手输的特殊单位放在末尾，不挤走预设。
  const [typedUnit, setTypedUnit] = useState(start[2])
  const units = unitsFor(name, custom)
  if (typedUnit && !/适量|少许/.test(typedUnit) && !units.includes(typedUnit)) units.push(typedUnit)
  const [groupOptions] = useState(() => [...new Set(['', ...groups, '腌料', '调料', '料汁', '蘸料', '配菜'])])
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
        <Icon name={iconFor(name, custom)} size={52} />
        <input
          aria-label={`${name}的用量`}
          className="field num !text-[20px] font-semibold"
          value={amount}
          placeholder="用量，比如 2 个"
          onChange={(e) => {
            const m = e.target.value.match(/^\s*([\d.½¼¾⅓⅔/-]*)\s*(.*)$/)!
            setNumber(m[1])
            setUnit(m[2])
            setTypedUnit(m[2])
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
            {groupOptions.map((g) => (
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
