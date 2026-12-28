// 餐桌：每一顿饭的日记。可以按时间往下翻，也可以看照片日历
import {
  IconCalendarMonth,
  IconChevronLeft,
  IconChevronRight,
  IconLayoutList,
  IconSearch,
  IconX,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { Meal } from '@shared/model'
import { Icon, Peek } from '@/art/Art'
import { mealNames, mealPhotos, MealCard } from '@/components/cards'
import { Unfinished } from '@/components/Drafts'
import { DrawSheet } from '@/components/DrawSheet'
import { Photo } from '@/components/photos'
import { Empty, IconButton, NameArt, SearchField, useGo, useHome } from '@/components/ui'
import { cx } from '@/lib/cx'
import {
  chefsText,
  dayName,
  isCooked,
  type Kitchen,
  PERIOD_ICONS,
  PLACE_INFO,
  planName,
  shortDate,
  today,
  weekday,
} from '@/lib/kitchen'
import { usePref } from '@/lib/prefs'
import type { MealForm } from './MealEditor'

function hello(hour: number) {
  if (hour < 5) return { word: '夜深了', ask: '还不睡，饿了吗？', mood: 'sleep' as const }
  if (hour < 10) return { word: '早上好', ask: '早饭吃点什么？', mood: 'happy' as const }
  if (hour < 14) return { word: '中午好', ask: '中午吃什么？', mood: 'happy' as const }
  if (hour < 17) return { word: '下午好', ask: '晚上想吃什么？', mood: 'happy' as const }
  if (hour < 21) return { word: '晚上好', ask: '今晚吃什么？', mood: 'happy' as const }
  return { word: '晚上好', ask: '明天吃什么？', mood: 'sleep' as const }
}

function Greeting() {
  const { k, me, duo } = useHome()
  const go = useGo()
  const [drawing, setDrawing] = useState(false)
  const { word, ask, mood } = hello(dayjs().hour())
  const plans = k.plans.filter((p) => p.date === today())
  const left = plans.filter((p) => !isCooked(k, p))
  const names = (left.length ? left : plans).map((p) => planName(k, p))
  return (
    <section className="card relative overflow-hidden !bg-butter-soft">
      <div className="px-4 pt-3.5 pb-11">
        <p className="text-[13px] text-mute">
          {k.names[me]}，{word}
        </p>
        <h2 className="mt-0.5 max-w-[60%] text-[20px] leading-snug font-semibold text-balance">
          {!plans.length
            ? ask
            : left.length
              ? [
                  '今天做',
                  ...names.slice(0, 2).map((n, i) => (i < Math.min(names.length, 2) - 1 ? `${n}、` : n)),
                  names.length > 2 ? `等 ${names.length} 道` : '',
                ].map((part, i) => (
                  <span key={i} className="inline-block">
                    {part}
                  </span>
                ))
              : '今天的菜都做好啦'}
        </h2>
        <div className="mt-2.5 flex gap-2">
          {plans.length ? (
            <button type="button" className="btn btn-small btn-main" onClick={() => go('/menu?tab=menu', true)}>
              看菜单
            </button>
          ) : k.dishes.length ? (
            <>
              <button type="button" className="btn btn-small btn-main" onClick={() => setDrawing(true)}>
                抽一道
              </button>
              <button type="button" className="btn btn-small" onClick={() => go('/menu?tab=menu', true)}>
                点菜
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-small btn-main" onClick={() => go('/recipes/new')}>
              先存道菜
            </button>
          )}
        </div>
      </div>
      <Peek
        duo={duo}
        mood={left.length === 0 && plans.length ? 'yum' : mood}
        width={138}
        className="absolute right-3 bottom-[26px] z-10"
      />
      <div className="gingham absolute inset-x-0 bottom-0 h-[26px] border-t-[1.5px] border-ink" />
      {drawing && <DrawSheet onClose={() => setDrawing(false)} />}
    </section>
  )
}

/** 往年今天，或者上个月今天 */
function Memory({ meals }: { meals: Meal[] }) {
  const { k } = useHome()
  const go = useGo()
  const found = useMemo(() => {
    const now = dayjs()
    const withPhotos = meals
      .map((meal) => ({ meal, photos: mealPhotos(meal, k.byMeal.get(meal.id) ?? []) }))
      .filter((m) => m.photos.length)
    const years = withPhotos.find(
      ({ meal }) => meal.at.slice(5, 10) === now.format('MM-DD') && !meal.at.startsWith(now.format('YYYY')),
    )
    if (years) return { ...years, when: `${now.year() - Number(years.meal.at.slice(0, 4))} 年前的今天` }
    const month = withPhotos.find(({ meal }) => meal.at.startsWith(now.subtract(1, 'month').format('YYYY-MM-DD')))
    return month && { ...month, when: '上个月的今天' }
  }, [meals, k.byMeal])
  if (!found) return null
  const names = mealNames(found.meal, k.byMeal.get(found.meal.id) ?? [])
  return (
    <button
      type="button"
      onClick={() => go(`/meals/${found.meal.id}`)}
      className="card press mt-3 flex w-full items-center gap-3 overflow-hidden p-2.5 text-left"
    >
      <span className="frame h-15 w-15 shrink-0 -rotate-3">
        <Photo id={found.photos[0]} alt={found.when} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-mute">{found.when}</span>
        <span className="block truncate text-[15px] font-semibold">
          {names.join('、') || found.meal.spot || found.meal.period}
        </span>
      </span>
      <IconChevronRight size={19} className="shrink-0 text-faint" />
    </button>
  )
}

function DayTitle({ date }: { date: string }) {
  const name = dayName(date)
  const full = shortDate(date)
  return (
    <h3 className="mb-2 flex items-baseline gap-2 px-0.5">
      <span className="text-[17px] font-semibold">{name}</span>
      <span className="text-[13px] text-mute">
        {name !== full && `${full} `}
        {weekday(date)}
      </span>
    </h3>
  )
}

const STEP = 14

function Timeline({ meals }: { meals: Meal[] }) {
  const days = useMemo(() => {
    const map = new Map<string, Meal[]>()
    for (const meal of meals) {
      const date = meal.at.slice(0, 10)
      map.set(date, [...(map.get(date) ?? []), meal])
    }
    return [...map]
  }, [meals])
  const [shown, setShown] = useState(STEP)
  const end = useRef<HTMLDivElement>(null)
  // 快翻到底时再多放两周，几年的记录也不会一次全摆出来
  useEffect(() => {
    if (!end.current || shown >= days.length) return
    const watch = new IntersectionObserver((entries) => entries[0].isIntersecting && setShown((n) => n + STEP), {
      rootMargin: '900px',
    })
    watch.observe(end.current)
    return () => watch.disconnect()
  }, [shown, days.length])
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const meal of meals) map.set(meal.at.slice(0, 7), (map.get(meal.at.slice(0, 7)) ?? 0) + 1)
    return map
  }, [meals])
  return (
    <div>
      {days.slice(0, shown).map(([date, list], i) => {
        const month = date.slice(0, 7)
        const turned = i > 0 && days[i - 1][0].slice(0, 7) !== month
        return (
          <section key={date} className="mb-5">
            {turned && (
              <p className="mb-4 flex items-center gap-3 pt-1 text-[13px] text-mute">
                <span className="h-px flex-1 bg-dash" />
                {dayjs(date).format(date.startsWith(String(dayjs().year())) ? 'M 月' : 'YYYY 年 M 月')} ·{' '}
                {counts.get(month)} 顿
                <span className="h-px flex-1 bg-dash" />
              </p>
            )}
            <DayTitle date={date} />
            <div className="grid items-start gap-3 md:grid-cols-2">
              {list.map((meal) => (
                <MealCard key={meal.id} meal={meal} />
              ))}
            </div>
          </section>
        )
      })}
      <div ref={end} />
      {shown >= days.length && (
        <p className="pb-2 text-center text-[13px] text-faint">从 {shortDate(days.at(-1)![0])} 开始记的</p>
      )}
    </div>
  )
}

function Calendar({ k, meals }: { k: Kitchen; meals: Meal[] }) {
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'))
  const [weekStart] = usePref<0 | 1>('weekStart', 1)
  const [day, setDay] = useState(today())
  const byDay = useMemo(() => {
    const map = new Map<string, Meal[]>()
    for (const meal of meals)
      if (meal.at.startsWith(month)) map.set(meal.at.slice(0, 10), [...(map.get(meal.at.slice(0, 10)) ?? []), meal])
    return map
  }, [meals, month])
  const first = dayjs(`${month}-01`)
  const lead = (first.day() - weekStart + 7) % 7
  const cells = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: first.daysInMonth() }, (_, i) => first.date(i + 1).format('YYYY-MM-DD')),
  ]
  const thisMonth = dayjs().format('YYYY-MM')
  const total = [...byDay.values()].flat()
  const move = (step: number) => {
    const next = first.add(step, 'month').format('YYYY-MM')
    setMonth(next)
    // 换月后停在那个月最近有记录的一天
    const last = meals.find((m) => m.at.startsWith(next))
    setDay(next === thisMonth ? today() : (last?.at.slice(0, 10) ?? `${next}-01`))
  }
  const chosen = byDay.get(day) ?? []

  return (
    <div className="mx-auto max-w-[560px]">
      <div className="card overflow-hidden px-2.5 pt-1.5 pb-3">
        <div className="flex items-center justify-between">
          <IconButton label="上个月" onClick={() => move(-1)}>
            <IconChevronLeft size={21} />
          </IconButton>
          <label className="press relative text-center">
            <span className="text-[16px] font-semibold">{first.format('YYYY 年 M 月')}</span>
            <span className="block text-[12px] text-mute">
              {total.length
                ? `${total.length} 顿 · 在家 ${total.filter((m) => m.place === 'home').length} 顿`
                : '还没有记录'}
            </span>
            <input
              type="month"
              aria-label="选月份"
              value={month}
              max={thisMonth}
              onChange={(e) => e.target.value && move(dayjs(e.target.value).diff(first, 'month'))}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
          <IconButton label="下个月" disabled={month >= thisMonth} onClick={() => move(1)}>
            <IconChevronRight size={21} />
          </IconButton>
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1 text-center text-[12px] text-mute">
          {Array.from({ length: 7 }, (_, i) => (
            <span key={i}>{'日一二三四五六'[(i + weekStart) % 7]}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {cells.map((date, i) => {
            if (!date) return <span key={`x${i}`} />
            const list = byDay.get(date) ?? []
            const photo = list.flatMap((m) => mealPhotos(m, k.byMeal.get(m.id) ?? []))[0]
            const name = list.flatMap((m) => mealNames(m, k.byMeal.get(m.id) ?? []))[0]
            const future = date > today()
            return (
              <button
                type="button"
                key={date}
                disabled={future}
                aria-label={`${shortDate(date)}，${list.length ? `${list.length} 顿` : '没有记录'}`}
                aria-pressed={day === date}
                onClick={() => setDay(date)}
                className={cx(
                  'relative aspect-square overflow-hidden rounded-xl',
                  list.length ? 'border-[1.5px] border-ink' : '',
                  day === date && 'outline-[2.5px] outline-offset-1 outline-tomato',
                )}
              >
                {photo ? (
                  <Photo id={photo} className="absolute inset-0" />
                ) : name ? (
                  <NameArt name={name} className="absolute inset-0" />
                ) : (
                  list.length > 0 && (
                    <span className="absolute inset-0 flex items-center justify-center bg-butter-soft">
                      <Icon name={PERIOD_ICONS[list[0].period]} size={26} />
                    </span>
                  )
                )}
                <span
                  className={cx(
                    'num absolute text-[12px]',
                    list.length
                      ? 'top-0 left-0 rounded-br-lg bg-white/90 px-1 leading-[1.35] font-semibold'
                      : 'inset-0 flex items-center justify-center',
                    future ? 'text-faint' : !list.length && 'text-mute',
                    date === today() && 'text-tomato-deep font-bold',
                  )}
                >
                  {Number(date.slice(8))}
                </span>
                {list.length > 1 && (
                  <span className="num absolute right-0 bottom-0 rounded-tl-lg bg-ink/80 px-1 text-[11px] leading-[1.4] text-white">
                    {list.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
      <div className="mt-4">
        <DayTitle date={day} />
        {chosen.length ? (
          <div className="grid gap-3">
            {chosen.map((meal) => (
              <MealCard key={meal.id} meal={meal} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl border-[1.5px] border-dashed border-dash py-6 text-center text-[14px] text-mute">
            这天没记
          </p>
        )}
      </div>
    </div>
  )
}

/** 搜菜名、店名、备注、谁做的、日期 */
function search(k: Kitchen, meals: Meal[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return meals.filter((meal) => {
    const dishes = k.byMeal.get(meal.id) ?? []
    const text = [
      ...mealNames(meal, dishes),
      meal.spot,
      meal.note,
      meal.period,
      PLACE_INFO[meal.place].label,
      dayjs(meal.at).format('YYYY年M月D日 M月D日'),
      ...dishes.flatMap((c) => [c.extra, c.nextTime, chefsText(k, c.chefs)]),
      ...[meal.id, ...dishes.map((c) => c.id)].flatMap((id) => (k.tastes.get(id) ?? []).map((t) => t.text)),
    ]
      .join(' ')
      .toLowerCase()
    return words.every((w) => text.includes(w))
  })
}

function describe(data: unknown) {
  const { meal, cooks } = data as MealForm
  const names = mealNames(meal, cooks)
  const day = dayName(meal.at.slice(0, 10))
  return `${day}${/日$/.test(day) ? '的' : ''}${meal.period}${names.length ? `（${names.join('、')}）` : ''}`
}

export default function Table() {
  const { k } = useHome()
  const go = useGo()
  const [view, setView] = usePref<'list' | 'month'>('tableView', 'list')
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const term = useDeferredValue(query.trim())
  const found = useMemo(() => (term ? search(k, k.diary, term) : k.diary), [k, term])

  return (
    <div className="pb-4">
      <header className="safe-top flex items-center gap-1 pb-3">
        <h1 className="flex-1 text-[22px] font-bold tracking-wide">喵汪厨房</h1>
        {k.diary.length > 0 && (
          <>
            <IconButton
              label={searching ? '收起搜索' : '搜索吃过的饭'}
              pressed={searching}
              onClick={() => {
                setSearching(!searching)
                setQuery('')
              }}
            >
              {searching ? <IconX size={23} /> : <IconSearch size={22} />}
            </IconButton>
            <IconButton
              label={view === 'list' ? '看日历' : '看时间线'}
              onClick={() => setView(view === 'list' ? 'month' : 'list')}
              className="-mr-2"
            >
              {view === 'list' ? <IconCalendarMonth size={24} /> : <IconLayoutList size={24} />}
            </IconButton>
          </>
        )}
      </header>

      {searching ? (
        <SearchField value={query} onChange={setQuery} placeholder="搜菜名、店名、备注、日期" autoFocus />
      ) : (
        <div className="md:mx-auto md:max-w-[560px]">
          <Unfinished kind="meal" describe={describe} />
          <Greeting />
          {view === 'list' && <Memory meals={k.diary} />}
        </div>
      )}

      <div className="mt-5">
        {!k.diary.length ? (
          <Empty scene="table" title="第一顿饭，从哪天记起？">
            <p className="max-w-[270px]">吃饭时拍一张就行，菜名、谁做的、好不好吃，想写再写。</p>
            <button type="button" className="btn btn-main" onClick={() => go('/meals/new')}>
              记第一顿
            </button>
          </Empty>
        ) : term && !found.length ? (
          <p className="py-14 text-center text-[15px] text-mute">没找到「{term}」</p>
        ) : view === 'month' && !searching ? (
          <Calendar k={k} meals={k.diary} />
        ) : (
          <>
            {term && <p className="mb-3 text-[13px] text-mute">找到 {found.length} 顿</p>}
            <Timeline key={term} meals={found} />
          </>
        )}
      </div>
    </div>
  )
}
