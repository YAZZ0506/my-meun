// 菜谱：按菜式、场景翻，也能按手头的食材搜
import { IconAdjustmentsHorizontal, IconPlus } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useDeferredValue, useMemo, useState } from 'react'
import type { Course, Recipe } from '@shared/model'
import { Icon } from '@/art/Art'
import type { IconKey } from '@/art/icons'
import { RecipeCard } from '@/components/cards'
import { Unfinished } from '@/components/Drafts'
import { Sheet } from '@/components/Sheet'
import { TagChip } from '@/components/TagPicker'
import { ChipStrip, Empty, SearchField, useFixedOptions, useGo, useHome } from '@/components/ui'
import { cx } from '@/lib/cx'
import { cooksFor, courseOf, matches, minutesOf, scoreOf } from '@/lib/kitchen'
import { usePref } from '@/lib/prefs'
import { COURSES, TAG_GROUPS } from '@/lib/presets'

type Sort = 'new' | 'recent' | 'often' | 'best'
const SORTS: { key: Sort; label: string }[] = [
  { key: 'new', label: '新存的' },
  { key: 'recent', label: '最近做的' },
  { key: 'often', label: '做得最多' },
  { key: 'best', label: '评分最高' },
]
type Quick = 'wanted' | 'never' | 'long' | 'fast'
const QUICK: { key: Quick; label: string; icon: IconKey }[] = [
  { key: 'wanted', label: '想做', icon: 'heart' },
  { key: 'fast', label: '30 分钟内', icon: 'flash' },
  { key: 'long', label: '好久没做', icon: 'moon' },
  { key: 'never', label: '还没做过', icon: 'plate' },
]

export default function Recipes() {
  const { k } = useHome()
  const go = useGo()
  const [query, setQuery] = useState('')
  const [course, setCourse] = useState<Course | ''>('')
  const [quick, setQuick] = useState<Quick | ''>('')
  const [tags, setTags] = useState<string[]>([])
  const [sort, setSort] = usePref<Sort>('recipeSort', 'new')
  const [filtering, setFiltering] = useState(false)
  const term = useDeferredValue(query.trim())

  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of k.dishes) for (const t of r.tags) map.set(t, (map.get(t) ?? 0) + 1)
    return map
  }, [k.dishes])
  const used = [...counts].sort((a, b) => b[1] - a[1]).map(([t]) => t)
  const quickTags = useFixedOptions(used.slice(0, 8), tags).filter((t) => counts.has(t))

  const list = useMemo(() => {
    const cooks = (r: Recipe) => cooksFor(k, r)
    const ok = k.dishes.filter((r) => {
      if (course && courseOf(r) !== course) return false
      if (!tags.every((t) => r.tags.includes(t))) return false
      if (quick === 'wanted' && !r.wanted) return false
      if (quick === 'never' && cooks(r).length) return false
      if (quick === 'fast' && !(minutesOf(r) > 0 && minutesOf(r) <= 30)) return false
      if (quick === 'long' && !(cooks(r).length && dayjs().diff(dayjs(cooks(r)[0].at), 'day') >= 30)) return false
      return matches(r, term)
    })
    if (sort === 'new') return ok
    const rank: Record<Exclude<Sort, 'new'>, (r: Recipe) => number> = {
      recent: (r) => (cooks(r)[0] ? dayjs(cooks(r)[0].at).valueOf() : 0),
      often: (r) => cooks(r).length,
      best: (r) => scoreOf(k, r),
    }
    return [...ok].sort((a, b) => rank[sort](b) - rank[sort](a))
  }, [k, course, tags, quick, term, sort])

  const describe = (data: unknown) => (data as { recipe: Recipe }).recipe.name.trim() || '还没起名字的菜'

  if (!k.dishes.length)
    return (
      <div className="pb-4">
        <header className="safe-top pb-2">
          <h1 className="text-[22px] font-bold">菜谱</h1>
        </header>
        <Unfinished kind="recipe" describe={describe} />
        <Empty scene="book" title="第一道菜，存什么好？">
          <p className="max-w-[280px]">自己拿手的、小红书上看到的都行。贴文案或者截图，会自动整理成食材和步骤。</p>
          <button type="button" className="btn btn-main" onClick={() => go('/recipes/new')}>
            存第一道菜
          </button>
        </Empty>
      </div>
    )

  const active = tags.length + (sort === 'new' ? 0 : 1)
  const clear = () => {
    setQuery('')
    setCourse('')
    setQuick('')
    setTags([])
  }
  const shelf = COURSES.filter((c) => k.dishes.some((r) => courseOf(r) === c.key))

  return (
    <div className="pb-4">
      <header className="safe-top flex items-center justify-between pb-3">
        <h1 className="text-[22px] font-bold">
          菜谱 <span className="num ml-0.5 text-[15px] font-normal text-mute">{k.dishes.length}</span>
        </h1>
        <button type="button" className="btn btn-small btn-butter" onClick={() => go('/recipes/new')}>
          <IconPlus size={18} />
          存菜谱
        </button>
      </header>
      <Unfinished kind="recipe" describe={describe} />
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <SearchField value={query} onChange={setQuery} placeholder="搜菜名，或者手头的食材" />
        </div>
        <button
          type="button"
          aria-label="排序和筛选"
          onClick={() => setFiltering(true)}
          className="press relative flex w-12 shrink-0 items-center justify-center rounded-2xl border-[1.5px] border-ink bg-white"
        >
          <IconAdjustmentsHorizontal size={22} />
          {active > 0 && (
            <span className="num absolute -top-1.5 -right-1.5 flex h-5 min-w-5 items-center justify-center rounded-full border-[1.5px] border-ink bg-tomato px-1 text-[11px] font-semibold">
              {active}
            </span>
          )}
        </button>
      </div>

      <div role="group" aria-label="菜式" className="strip -mx-4 mt-4 gap-1 px-3">
        {[{ key: '' as const, label: '全部', icon: 'cloche' as const }, ...shelf].map((c) => (
          <button
            type="button"
            key={c.key}
            aria-pressed={course === c.key}
            onClick={() => setCourse(course === c.key ? '' : c.key)}
            className="press flex w-17 shrink-0 flex-col items-center gap-1"
          >
            <span
              className={cx(
                'flex h-14 w-14 items-center justify-center rounded-[18px] border-[1.5px] transition-colors',
                course === c.key ? 'border-ink bg-butter' : 'border-dash bg-white',
              )}
            >
              <Icon name={c.icon} size={37} />
            </span>
            <span className={cx('text-[12px] whitespace-nowrap', course === c.key ? 'font-semibold' : 'text-mute')}>
              {c.label}
            </span>
          </button>
        ))}
      </div>
      <ChipStrip className="mt-3" label="快速筛选">
        {QUICK.map((q) => (
          <button
            type="button"
            key={q.key}
            className="chip"
            aria-pressed={quick === q.key}
            onClick={() => setQuick(quick === q.key ? '' : q.key)}
          >
            <Icon name={q.icon} size={18} />
            {q.label}
          </button>
        ))}
        {quickTags.map((t) => (
          <TagChip
            key={t}
            name={t}
            on={tags.includes(t)}
            onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}
          />
        ))}
      </ChipStrip>

      {list.length ? (
        <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {list.map((r) => (
            <RecipeCard key={r.id} recipe={r} />
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4 py-14 text-center">
          <Icon name="plate" size={72} />
          <p className="text-[15px] text-mute">没有符合的菜</p>
          <button type="button" className="btn btn-small" onClick={clear}>
            看全部
          </button>
        </div>
      )}

      {filtering && (
        <Sheet
          title="排序和筛选"
          onClose={() => setFiltering(false)}
          footer={
            <button type="button" className="btn btn-main w-full" onClick={() => setFiltering(false)}>
              看这 {list.length} 道
            </button>
          }
        >
          <h3 className="mb-2 text-[14px] font-semibold">排在前面的</h3>
          <div className="flex flex-wrap gap-2">
            {SORTS.map((s) => (
              <button
                type="button"
                key={s.key}
                className="chip"
                aria-pressed={sort === s.key}
                onClick={() => setSort(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
          {[
            ...TAG_GROUPS.map((g) => ({
              key: g.key,
              label: g.label,
              names: g.tags.map((t) => t.name).filter((t) => counts.has(t)),
            })),
            {
              key: 'own',
              label: '我们自己的标签',
              names: used.filter((t) => !TAG_GROUPS.some((g) => g.tags.some((x) => x.name === t))),
            },
          ]
            .filter((g) => g.names.length)
            .map((g) => (
              <section key={g.key} className="mt-5">
                <h3 className="mb-2 text-[14px] font-semibold">{g.label}</h3>
                <div className="flex flex-wrap gap-2">
                  {g.names.map((t) => (
                    <TagChip
                      key={t}
                      name={t}
                      on={tags.includes(t)}
                      onClick={() => setTags(tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t])}
                    />
                  ))}
                </div>
              </section>
            ))}
          {!used.length && (
            <p className="mt-5 text-[14px] text-mute">给菜谱贴上「早餐」「便当」这样的场景，就能在这里筛。</p>
          )}
        </Sheet>
      )}
    </div>
  )
}
