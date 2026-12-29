// 菜单：这几天吃什么，谁点的；买菜：按货架分好的清单
import {
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconDice3,
  IconPlus,
  IconShoppingCartPlus,
  IconTrash,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useEffect, useMemo, useState } from 'react'
import { useSearch } from 'wouter'
import { inPounds, splitIngredients, sumAmounts } from '@shared/amounts'
import type { CustomFood, Item, Plan } from '@shared/model'
import { Icon } from '@/art/Art'
import { type Choice, DishPicker } from '@/components/DishPicker'
import { DrawSheet } from '@/components/DrawSheet'
import { FoodPicker } from '@/components/FoodPicker'
import { FridgeSheet } from '@/components/FridgeSheet'
import { Sheet } from '@/components/Sheet'
import { TimelineSheet } from '@/components/TimelineSheet'
import { showToast } from '@/components/Toast'
import { DishCover, Empty, Face, NameArt, Segmented, useGo, useHome } from '@/components/ui'
import { messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import { AISLES, AISLE_KEYS, aisleOf, foodOf, iconFor } from '@/lib/foods'
import { type FoodPick, pickFoods } from '@/lib/foodSelection'
import {
  isCooked,
  mainIngredients,
  nearDay,
  newItem,
  newPlan,
  newRecipe,
  planName,
  today,
  weekday,
} from '@/lib/kitchen'
import { usePref } from '@/lib/prefs'
import { save } from '@/lib/sync'

const attempt = async (work: () => Promise<unknown>) => {
  try {
    await work()
    return true
  } catch (e) {
    showToast(messageOf(e))
    return false
  }
}

function PlanSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { k } = useHome()
  const go = useGo()
  const [note, setNote] = useState(plan.note)
  const recipe = k.recipes.get(plan.recipeId)
  const days = Array.from({ length: 7 }, (_, i) => dayjs(today()).add(i, 'day').format('YYYY-MM-DD')).filter(
    (d) => d !== plan.date,
  )
  const close = () => {
    if (note.trim() !== plan.note) void attempt(() => save([{ ...plan, note: note.trim() }]))
    onClose()
  }
  const open = async () => {
    if (recipe) {
      onClose()
      return go(`/recipes/${recipe.id}`)
    }
    const next = newRecipe(plan.name)
    if (await attempt(() => save([next, { ...plan, recipeId: next.id }]))) {
      onClose()
      go(`/recipes/${next.id}/edit`)
    }
  }
  return (
    <Sheet title={planName(k, plan)} onClose={close}>
      <div className="flex flex-col gap-4">
        <button type="button" className="btn btn-main" onClick={() => void open()}>
          {recipe ? '看做法' : '写上做法'}
          <IconArrowRight size={19} />
        </button>
        <input
          className="field"
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
          placeholder="有什么要求？比如 多放点辣"
          aria-label="备注"
        />
        <div>
          <h3 className="mb-2 text-[14px] font-semibold">挪到</h3>
          <div className="flex flex-wrap gap-2">
            {days.map((date) => (
              <button
                type="button"
                key={date}
                className="chip"
                onClick={async () => {
                  if (await attempt(() => save([{ ...plan, note: note.trim(), date }])))
                    showToast(`挪到${nearDay(date)}了`)
                  onClose()
                }}
              >
                {nearDay(date)}
                <span className="num text-[12px] text-mute">{dayjs(date).format('M/D')}</span>
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="mx-auto flex items-center gap-1.5 px-4 py-1 text-[15px] text-tomato-deep"
          onClick={async () => {
            await attempt(() => save([{ ...plan, deleted: 1 }]))
            onClose()
          }}
        >
          <IconTrash size={18} />
          不吃这道了
        </button>
      </div>
    </Sheet>
  )
}

function DishRow({ plan, dark, onOpen }: { plan: Plan; dark?: boolean; onOpen: () => void }) {
  const { k } = useHome()
  const recipe = k.recipes.get(plan.recipeId)
  const done = isCooked(k, plan)
  return (
    <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 py-2 text-left">
      <span className={cx('frame h-12 w-12 shrink-0 !rounded-xl', done && 'opacity-55')}>
        {recipe ? <DishCover recipe={recipe} /> : <NameArt name={plan.name} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cx('block truncate text-[16px] font-semibold', done && 'line-through opacity-60')}>
          {planName(k, plan)}
        </span>
        {plan.note && (
          <span className={cx('block truncate text-[13px]', dark ? 'text-white/75' : 'text-mute')}>{plan.note}</span>
        )}
      </span>
      {done ? (
        <span className={cx('flex items-center gap-1 text-[13px]', dark ? 'text-butter' : 'text-mint-deep')}>
          <IconCheck size={17} stroke={2.6} />
          做好了
        </span>
      ) : (
        <span className={cx('flex items-center gap-1 text-[12px]', dark ? 'text-white/75' : 'text-mute')}>
          <Face id={plan.by} size={26} />
          <span className="max-[360px]:sr-only">点的</span>
        </span>
      )}
    </button>
  )
}

function MenuBoard({ onShop }: { onShop: () => void }) {
  const { k, me } = useHome()
  const [adding, setAdding] = useState<string>()
  const [opened, setOpened] = useState<Plan>()
  const [drawing, setDrawing] = useState(false)
  const [tool, setTool] = useState<'timeline' | 'fridge'>()
  const now = today()
  const days = Array.from({ length: 6 }, (_, i) =>
    dayjs(now)
      .add(i + 1, 'day')
      .format('YYYY-MM-DD'),
  )
  const on = (date: string) => k.plans.filter((p) => p.date === date)
  const missed = k.plans.filter(
    (p) => p.date < now && p.date >= dayjs(now).subtract(3, 'day').format('YYYY-MM-DD') && !isCooked(k, p),
  )
  const ahead = k.plans.filter((p) => p.date >= now && p.date <= days.at(-1)! && !isCooked(k, p))
  const todays = on(now)

  const add = (date: string, choices: Choice[]) => {
    const first = Date.now()
    void attempt(() => save(choices.map((c, i) => ({ ...newPlan(date, c, me), createdAt: first + i }))))
    setAdding(undefined)
  }
  /** 菜单上的菜要用的，减掉清单里已经有的 */
  const shop = async () => {
    const listed = new Set(k.items.map((i) => `${i.from}|${i.name}`))
    const first = Date.now()
    const items = ahead
      .flatMap((p) => {
        const recipe = k.recipes.get(p.recipeId)
        return recipe ? mainIngredients(recipe).map((i) => ({ ...i, from: recipe.name })) : []
      })
      .filter((i) => i.name !== '水' && !listed.has(`${i.from}|${i.name}`))
      .map((i, n) => ({ ...newItem(i.name, i.amount, me, i.from), createdAt: first + n }))
    if (!items.length)
      return showToast(ahead.some((p) => k.recipes.get(p.recipeId)) ? '要买的都在清单里了' : '这些菜还没写食材')
    if (await attempt(() => save(items))) {
      showToast(`${items.length} 样加进买菜清单`)
      onShop()
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[20px] border-[1.5px] border-ink bg-[#c58b5b] p-2">
        <div className="rounded-[13px] border-[1.5px] border-ink bg-[#54685b] px-4 pt-3 pb-4 text-[#fff6e4]">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[19px] font-bold">今日菜单</h2>
            <span className="num text-[13px] text-white/75">
              {dayjs(now).format('M月D日')} {weekday(now)}
            </span>
          </div>
          {todays.length ? (
            <div className="mt-1 [&>*+*]:border-t [&>*+*]:border-dashed [&>*+*]:border-white/30">
              {todays.map((p) => (
                <DishRow key={p.id} plan={p} dark onOpen={() => setOpened(p)} />
              ))}
            </div>
          ) : (
            <p className="py-4 text-[15px] text-white/80">还空着。想吃什么就点，另一位会看到。</p>
          )}
          <div className="mt-2 flex gap-2.5">
            <button
              type="button"
              className="btn btn-small !min-h-10 flex-1 !bg-butter text-ink"
              onClick={() => setAdding(now)}
            >
              <IconPlus size={18} />
              点菜
            </button>
            {k.dishes.length > 1 && (
              <button
                type="button"
                className="btn btn-small !min-h-10 flex-1 text-ink"
                onClick={() => setDrawing(true)}
              >
                <IconDice3 size={18} />
                抽一道
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          className="btn btn-small !min-h-12 !px-1 hover:!bg-butter-soft"
          onClick={() => setTool('timeline')}
        >
          <Icon name="pot" size={27} />
          出餐时间线
        </button>
        <button
          type="button"
          className="btn btn-small !min-h-12 !px-1 hover:!bg-mint-soft"
          onClick={() => setTool('fridge')}
        >
          <Icon name="fridge" size={27} />
          冰箱剩菜挑战
        </button>
      </div>

      {missed.length > 0 && (
        <section className="rounded-[18px] border-[1.5px] border-dashed border-faint px-4 py-3">
          <h3 className="text-[14px] text-mute">前两天点了没做的，挪到今天？</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {missed.map((p) => (
              <button
                type="button"
                key={p.id}
                className="chip"
                onClick={() => void attempt(() => save([{ ...p, date: now }]))}
              >
                {planName(k, p)}
                <IconArrowRight size={15} />
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="card rows overflow-hidden">
        {days.map((date) => {
          const plans = on(date)
          return (
            <div key={date} className="flex gap-2 py-1.5 pr-2 pl-4">
              <span className="w-13 shrink-0 pt-3">
                <span className="block text-[15px] font-semibold">{nearDay(date)}</span>
                <span className="num block text-[12px] text-mute">{dayjs(date).format('M/D')}</span>
              </span>
              <div className="min-w-0 flex-1 self-center">
                {plans.map((p) => (
                  <DishRow key={p.id} plan={p} onOpen={() => setOpened(p)} />
                ))}
              </div>
              <button
                type="button"
                aria-label={`给${nearDay(date)}点菜`}
                onClick={() => setAdding(date)}
                className="press flex h-11 w-11 shrink-0 items-center justify-center self-start text-mute"
              >
                <IconPlus size={21} />
              </button>
            </div>
          )
        })}
      </section>
      {ahead.length > 0 && (
        <button type="button" className="btn btn-butter" onClick={() => void shop()}>
          <IconShoppingCartPlus size={21} />
          把这几天要买的加进清单
        </button>
      )}

      {adding && (
        <DishPicker
          title={`${nearDay(adding)}吃什么`}
          action="就点这些"
          taken={on(adding).map((p) => p.recipeId)}
          onClose={() => setAdding(undefined)}
          onDone={(c) => add(adding, c)}
        />
      )}
      {opened && <PlanSheet plan={opened} onClose={() => setOpened(undefined)} />}
      {drawing && <DrawSheet onClose={() => setDrawing(false)} />}
      {tool === 'timeline' && <TimelineSheet plans={todays} onClose={() => setTool(undefined)} />}
      {tool === 'fridge' && <FridgeSheet onClose={() => setTool(undefined)} />}
    </div>
  )
}

/** 小葱、葱花、香葱是同一样东西，买的时候合在一行 */
interface Line {
  key: string
  name: string
  en: string
  custom?: CustomFood
  items: Item[]
}
function toLines(items: Item[], foodByName: Map<string, CustomFood>): Line[] {
  const lines = new Map<string, Line>()
  for (const item of items) {
    const custom = foodByName.get(item.name)
    const food = custom ? undefined : foodOf(item.name)
    const key = food?.name ?? item.name
    const line = lines.get(key) ?? { key, name: item.name, en: food?.en ?? '', custom, items: [] }
    if (line.items.some((i) => i.name !== item.name)) line.name = key
    line.items.push(item)
    lines.set(key, line)
  }
  return [...lines.values()]
}

function LineRow({ line, onEdit }: { line: Line; onEdit: () => void }) {
  const done = line.items.every((i) => i.done)
  const amount = sumAmounts(line.items.map((i) => i.amount))
  const pounds = inPounds(amount)
  const from = [...new Set(line.items.map((i) => i.from).filter(Boolean))].join('、')
  return (
    <li className="flex items-center">
      <button
        type="button"
        aria-pressed={done}
        aria-label={`${line.name}${done ? '，买好了' : ''}`}
        onClick={() =>
          void attempt(() => save(line.items.filter((i) => i.done === done).map((i) => ({ ...i, done: !done }))))
        }
        className="flex min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 text-left"
      >
        <span
          className={cx(
            'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-[1.5px]',
            done ? 'border-mint-deep bg-mint-deep text-white' : 'border-ink bg-white',
          )}
        >
          {done && <IconCheck size={15} stroke={3} />}
        </span>
        <Icon name={iconFor(line.name, line.custom)} size={32} className={done ? 'opacity-40' : undefined} />
        <span className={cx('min-w-0 flex-1', done && 'text-mute')}>
          <span className={cx('text-[16px]', done && 'line-through')}>{line.name}</span>
          <span className="ml-1.5 text-[12px] text-mute">{line.en}</span>
          {from && !done && <span className="block truncate text-[12px] text-mute">{from}</span>}
        </span>
      </button>
      <button
        type="button"
        aria-label={`改${line.name}`}
        onClick={onEdit}
        className="num max-w-[38%] shrink-0 self-stretch px-3 text-right text-[14px]"
      >
        {amount || <span className="text-faint">改</span>}
        {pounds && !done && <span className="block text-[12px] text-mute">≈ {pounds}</span>}
      </button>
    </li>
  )
}

function LineSheet({ line, onClose }: { line: Line; onClose: () => void }) {
  const [rows, setRows] = useState(line.items)
  const close = () => {
    const changed = rows.filter((r) => {
      const old = line.items.find((i) => i.id === r.id)!
      return old.name !== r.name || old.amount !== r.amount
    })
    if (changed.length) void attempt(() => save(changed.filter((r) => r.name.trim())))
    onClose()
  }
  return (
    <Sheet title={line.name} onClose={close}>
      <div className="flex flex-col gap-3">
        {rows.map((item, i) => (
          <div key={item.id}>
            {item.from && <p className="mb-1 text-[13px] text-mute">{item.from}要用</p>}
            <div className="flex gap-2">
              <input
                className="field min-w-0 flex-[3]"
                value={item.name}
                aria-label="名字"
                onChange={(e) =>
                  setRows(rows.map((r, n) => (n === i ? { ...r, name: e.target.value, bundleIds: undefined } : r)))
                }
              />
              <input
                className="field num min-w-0 flex-[2]"
                value={item.amount}
                aria-label="数量"
                placeholder="数量"
                onChange={(e) => setRows(rows.map((r, n) => (n === i ? { ...r, amount: e.target.value } : r)))}
              />
            </div>
          </div>
        ))}
        <button type="button" className="btn btn-main mt-1" onClick={close}>
          好
        </button>
        <button
          type="button"
          className="mx-auto flex items-center gap-1.5 px-4 py-1 text-[15px] text-tomato-deep"
          onClick={() => {
            void attempt(() => save(line.items.map((i) => ({ ...i, deleted: 1 }))))
            onClose()
          }}
        >
          <IconTrash size={18} />
          不买了
        </button>
      </div>
    </Sheet>
  )
}

function Shopping({ lines }: { lines: Line[] }) {
  const { k, me } = useHome()
  const [text, setText] = useState('')
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<Line>()
  const [showDone, setShowDone] = useState(false)
  const left = lines.filter((l) => !l.items.every((i) => i.done))
  const done = lines.filter((l) => l.items.every((i) => i.done))
  const taken = k.items.filter((i) => !i.done)

  const pick = (option: FoodPick) => {
    const next = pickFoods(taken, option, (i) => ({ ...newItem(i.name, i.amount, me), bundleIds: i.bundleIds }))
    const previous = new Set(taken)
    const kept = new Set(next.map((i) => i.id))
    const changed = next.filter((i) => !previous.has(i))
    const removed = taken.filter((i) => !kept.has(i.id)).map((i) => ({ ...i, deleted: 1 as const }))
    if (changed.length || removed.length) void attempt(() => save([...changed, ...removed]))
  }

  const add = (list: { name: string; amount: string }[]) => {
    const first = Date.now()
    if (list.length)
      void attempt(() => save(list.map((i, n) => ({ ...newItem(i.name, i.amount, me), createdAt: first + n }))))
  }
  const commit = () => {
    add(splitIngredients(text))
    setText('')
  }
  return (
    <div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          commit()
        }}
      >
        <input
          className="field min-w-0 flex-1"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="要买什么？牛奶 1 盒"
          aria-label="要买什么"
          enterKeyHint="done"
        />
        {text.trim() ? (
          <button type="submit" className="btn btn-main !px-4" aria-label="加上">
            <IconPlus size={21} />
          </button>
        ) : (
          <button type="button" className="btn btn-butter !px-4 !text-[15px]" onClick={() => setPicking(true)}>
            <Icon name="basket" size={24} />挑
          </button>
        )}
      </form>

      {!lines.length ? (
        <Empty scene="basket" title="清单空着">
          <p className="max-w-[270px]">
            在菜谱里点「加进买菜清单」，或者从菜单一次加好几天的。同样的东西会合在一起，按超市的货架分好。
          </p>
        </Empty>
      ) : (
        <>
          <div
            className="mt-4 flex items-center gap-3"
            role="img"
            aria-label={`买好了 ${done.length} 样，共 ${lines.length} 样`}
          >
            <span className="h-2.5 flex-1 overflow-hidden rounded-full border border-ink bg-white">
              <span
                className="block h-full bg-mint transition-[width]"
                style={{ width: `${(done.length / lines.length) * 100}%` }}
              />
            </span>
            <span className="num text-[13px] text-mute">
              {done.length} / {lines.length}
            </span>
          </div>
          {!left.length && <p className="pt-8 pb-3 text-center text-[16px] font-semibold">都买齐了，回家做饭！</p>}
          <div className="md:columns-2 md:gap-4">
            {AISLE_KEYS.map((aisle) => {
              const list = left.filter((l) => (l.custom?.aisle ?? aisleOf(l.name)) === aisle)
              if (!list.length) return null
              return (
                <section key={aisle} className="mt-4 break-inside-avoid">
                  <h3 className="mb-1.5 flex items-center gap-1.5 px-0.5 text-[14px] font-semibold">
                    <Icon name={AISLES[aisle].icon} size={20} />
                    {AISLES[aisle].label}
                  </h3>
                  <ul className="card rows overflow-hidden">
                    {list.map((l) => (
                      <LineRow key={l.key} line={l} onEdit={() => setEditing(l)} />
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
          {done.length > 0 && (
            <section className="mt-6">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  aria-expanded={showDone}
                  onClick={() => setShowDone(!showDone)}
                  className="flex items-center gap-1 py-2 text-[14px] text-mute"
                >
                  买好了 {done.length} 样
                  <IconChevronDown size={17} className={cx('transition-transform', showDone && 'rotate-180')} />
                </button>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    void attempt(() => save(done.flatMap((l) => l.items).map((i) => ({ ...i, deleted: 1 }))))
                  }
                >
                  清掉
                </button>
              </div>
              {showDone && (
                <ul className="card rows mt-1 overflow-hidden">
                  {done.map((l) => (
                    <LineRow key={l.key} line={l} onEdit={() => setEditing(l)} />
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}
      {picking && <FoodPicker title="挑要买的" taken={taken} onPick={pick} onClose={() => setPicking(false)} />}
      {editing && <LineSheet line={editing} onClose={() => setEditing(undefined)} />}
    </div>
  )
}

export default function Menu() {
  const { k } = useHome()
  const search = useSearch()
  const [tab, setTab] = usePref<'menu' | 'shop'>('menuTab', 'menu')
  const wanted = new URLSearchParams(search).get('tab')
  useEffect(() => {
    if (wanted !== 'menu' && wanted !== 'shop') return
    setTab(wanted)
    window.history.replaceState(window.history.state, '', '/menu')
    // 只在别的页面指定了要看哪一栏时切一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted])
  const lines = useMemo(() => toLines(k.items, k.foodByName), [k.items, k.foodByName])
  const left = lines.filter((l) => !l.items.every((i) => i.done)).length
  return (
    <div className="pb-4 md:mx-auto md:max-w-[640px]">
      <header className="safe-top pb-3">
        <Segmented
          label="菜单和买菜"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'menu', label: '菜单' },
            {
              value: 'shop',
              label: (
                <>
                  买菜
                  {left > 0 && (
                    <span className="num rounded-full bg-tomato px-1.5 text-[12px] leading-[1.5] font-semibold text-ink">
                      {left}
                    </span>
                  )}
                </>
              ),
            },
          ]}
        />
      </header>
      {tab === 'menu' ? <MenuBoard onShop={() => setTab('shop')} /> : <Shopping lines={lines} />}
    </div>
  )
}
