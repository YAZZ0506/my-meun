// 记一顿：照片在最前面，其他都可以不填
import { IconBulb, IconChevronDown, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  type Cook,
  type Meal,
  PEOPLE,
  PERIODS,
  type Period,
  type Person,
  PLACES,
  type Place,
  type Recipe,
} from '@shared/model'
import { Icon } from '@/art/Art'
import { type Choice, DishPicker } from '@/components/DishPicker'
import { LeaveSheet, useDraftId } from '@/components/Drafts'
import { PhotoEditor } from '@/components/PhotoEditor'
import { Photo, PhotoInput } from '@/components/photos'
import { Confirm } from '@/components/Sheet'
import { celebrate, showToast } from '@/components/Toast'
import {
  ChipStrip,
  DishCover,
  Face,
  NameArt,
  PageHeader,
  PawsInput,
  SCORE_WORDS,
  SectionTitle,
  Segmented,
  useBack,
  useGo,
  useHome,
} from '@/components/ui'
import { messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import { useDraft } from '@/lib/draft'
import { takeOver } from '@/lib/handoff'
import {
  cooksFor,
  isCooked,
  minuteOf,
  newCook,
  newMeal,
  newRecipe,
  newTaste,
  PERIOD_ICONS,
  periodAt,
  PLACE_INFO,
  shortDate,
  sourceTab,
  tasteOf,
  today,
} from '@/lib/kitchen'
import { takenAt } from '@/lib/photos'
import { save } from '@/lib/sync'

export interface MealForm {
  meal: Meal
  cooks: Cook[]
  /** 顺手新建的菜谱 */
  quick: Recipe[]
  /** 我打的分：菜或整顿饭的编号 → 几爪 */
  scores: Record<string, number>
  before: { meal: Meal | null; cooks: Cook[] }
  /** 时间、餐次是不是自己改过；没改过就跟着照片的拍摄时间走 */
  ownTime: boolean
  ownPeriod: boolean
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const WHO: { value: string; ids: Person[] }[] = [
  ...PEOPLE.map((p) => ({ value: p, ids: [p] })),
  { value: 'both', ids: [...PEOPLE] },
]

function CookCard({
  cook,
  recipe,
  form,
  change,
  onScore,
  onRemove,
  drafts,
}: {
  cook: Cook
  recipe?: Recipe
  form: MealForm
  change: (patch: (cook: Cook) => Cook) => void
  onScore: (score: number) => void
  onRemove: () => void
  drafts: Parameters<typeof PhotoEditor>[0]['drafts']
}) {
  const { k } = useHome()
  const isNew = !form.before.cooks.some((c) => c.id === cook.id)
  const [open, setOpen] = useState(cook.photos.length > 0 || !!cook.extra || !!cook.nextTime)
  const reminder = isNew ? k.byRecipe.get(cook.recipeId)?.find((c) => c.at <= cook.at)?.nextTime : undefined
  const sources = recipe?.sources ?? []
  const score = form.scores[cook.id] ?? 0
  return (
    <article className="card overflow-hidden">
      <div className="flex items-center gap-3 px-3 pt-3">
        <span className="frame h-13 w-13 shrink-0 !rounded-xl">
          {cook.photos[0] ? (
            <Photo id={cook.photos[0]} draft={drafts.photos.find((p) => p.id === cook.photos[0])} />
          ) : recipe ? (
            <DishCover recipe={recipe} />
          ) : (
            <NameArt name={cook.recipeName} />
          )}
        </span>
        <h3 className="min-w-0 flex-1 text-[17px] leading-snug font-semibold">{cook.recipeName}</h3>
        <button
          type="button"
          aria-label={`移除${cook.recipeName}`}
          onClick={onRemove}
          className="press flex h-9 w-9 shrink-0 items-center justify-center text-mute"
        >
          <IconX size={20} />
        </button>
      </div>
      <div className="flex flex-col gap-3 px-3 pt-3 pb-3">
        <Segmented
          label={`${cook.recipeName}谁做的`}
          value={cook.chefs.length > 1 ? 'both' : cook.chefs[0]}
          onChange={(v) => change((c) => ({ ...c, chefs: WHO.find((w) => w.value === v)!.ids }))}
          options={WHO.map((w) => ({
            value: w.value,
            label: (
              <>
                {w.ids.length === 1 && <Face id={w.ids[0]} size={22} />}
                {w.ids.length === 1 ? k.names[w.ids[0]] : '一起做'}
              </>
            ),
          }))}
        />
        {sources.length > 1 && (
          <ChipStrip label="照着哪种做法">
            {sources.map((s) => (
              <button
                type="button"
                key={s.id}
                className="chip"
                aria-pressed={cook.source.id === s.id}
                onClick={() => change((c) => ({ ...c, source: s }))}
              >
                {sourceTab(s, sources)}
              </button>
            ))}
          </ChipStrip>
        )}
        {reminder && (
          <p className="flex gap-2 rounded-xl bg-butter-soft px-3 py-2 text-[14px] leading-relaxed whitespace-pre-wrap">
            <IconBulb size={18} className="mt-0.5 shrink-0" />
            上次说：{reminder}
          </p>
        )}
      </div>
      {open && (
        <div className="flex flex-col gap-3 border-t border-dashed border-dash px-3 pt-3 pb-3">
          <div className="px-1">
            <PhotoEditor
              ids={cook.photos}
              label="成品照"
              drafts={drafts}
              onChange={(next) => change((c) => ({ ...c, photos: next(c.photos) }))}
            />
          </div>
          <div className="flex items-center gap-1">
            <PawsInput label={`我给${cook.recipeName}打几分`} score={score} size={25} onChange={onScore} />
            <span className="text-[13px] text-mute">{score ? SCORE_WORDS[score] : '我觉得'}</span>
          </div>
          <textarea
            className="field"
            rows={2}
            aria-label="这次有什么不一样"
            placeholder="这次有什么不一样？比如 多焖了 5 分钟"
            value={cook.extra}
            onChange={(e) => change((c) => ({ ...c, extra: e.target.value }))}
          />
          <textarea
            className="field"
            rows={2}
            aria-label="下次记得"
            placeholder="下次记得什么？再做时会提醒"
            value={cook.nextTime}
            onChange={(e) => change((c) => ({ ...c, nextTime: e.target.value }))}
          />
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-center gap-1 border-t border-dashed border-dash py-2.5 text-[14px] text-mute"
      >
        {open ? '收起' : '成品照、评分、下次记得'}
        <IconChevronDown size={17} className={cx('transition-transform', open && 'rotate-180')} />
      </button>
    </article>
  )
}

function OrderInput({ orders, onChange }: { orders: string[]; onChange: (orders: string[]) => void }) {
  const [text, setText] = useState('')
  const add = (value = text) => {
    const next = value
      .split(/[、，,;；\n]+/)
      .map((s) => s.trim().slice(0, 80))
      .filter(Boolean)
    if (next.length) onChange([...new Set([...orders, ...next])])
    setText('')
  }
  return (
    <div>
      {orders.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {orders.map((name) => (
            <button
              type="button"
              key={name}
              className="chip"
              aria-label={`去掉${name}`}
              onClick={() => onChange(orders.filter((o) => o !== name))}
            >
              {name}
              <IconX size={15} className="text-mute" />
            </button>
          ))}
        </div>
      )}
      <input
        className="field"
        value={text}
        aria-label="点了什么"
        placeholder="点了什么？写一个按一下回车"
        enterKeyHint="done"
        onChange={(e) => (/[、，]$/.test(e.target.value) ? add(e.target.value) : setText(e.target.value))}
        onBlur={() => add()}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          e.preventDefault()
          add()
        }}
      />
    </div>
  )
}

export default function MealEditor({ meal: saved }: { meal?: Meal }) {
  const { k, me } = useHome()
  const go = useGo()
  const { id, query } = useDraftId(saved?.id)
  const dish = k.recipes.get(query.get('dish') ?? '')
  const goBack = useBack(saved ? `/meals/${saved.id}` : '/')

  const draft = useDraft<MealForm>(`meal:${id}`, () => {
    const meal = saved ?? { ...newMeal(), id }
    const cooks = saved ? (k.byMeal.get(saved.id) ?? []) : []
    const extra =
      dish && !cooks.some((c) => c.recipeId === dish.id)
        ? [newCook(meal, dish, me, query.get('source') ?? undefined)]
        : []
    const scores = Object.fromEntries(
      [id, ...cooks.map((c) => c.id)].flatMap((target) =>
        tasteOf(k, target, me)?.score ? [[target, tasteOf(k, target, me)!.score]] : [],
      ),
    )
    return {
      meal,
      cooks: [...cooks, ...extra],
      quick: [],
      scores,
      before: { meal: saved ?? null, cooks },
      ownTime: !!saved,
      ownPeriod: !!saved,
    }
  })
  const { value: form, change } = draft
  const [picking, setPicking] = useState(query.get('add') === '1')
  const [leaving, setLeaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving] = useState(false)

  const setMeal = (patch: Partial<Meal>) => change((f) => ({ ...f, meal: { ...f.meal, ...patch } }))
  const setTime = (at: string, own: boolean) =>
    change((f) => {
      const period = f.ownPeriod ? f.meal.period : periodAt(dayjs(at))
      return {
        ...f,
        ownTime: own || f.ownTime,
        meal: { ...f.meal, at, period },
        cooks: f.cooks.map((c) => (c.at === f.meal.at ? { ...c, at } : c)),
      }
    })
  /** 新记的一顿，用第一张照片的拍摄时间 */
  const followPhotos = async (files: File[], fresh: boolean) => {
    if (!fresh) return
    for (const file of files) {
      const time = await takenAt(file)
      if (time) return setTime(minuteOf(time), false)
    }
  }

  // 在「+」里已经选好的照片
  const ready = draft.ready
  const received = useRef(false)
  useEffect(() => {
    if (!ready || received.current) return
    received.current = true
    const files = takeOver()
    if (!files.length) return
    void draft.pick(files, { onError: showToast }).then((added) => {
      change((f) => ({ ...f, meal: { ...f.meal, photos: [...f.meal.photos, ...added.map((p) => p.id)] } }))
      void followPhotos(files, true)
    })
  })

  const spots = useMemo(() => {
    const count = new Map<string, number>()
    for (const m of k.diary) if (m.spot) count.set(m.spot, (count.get(m.spot) ?? 0) + 1)
    return [...count].sort((a, b) => b[1] - a[1]).map(([name]) => name)
  }, [k.diary])

  if (!ready) return null
  const { meal, cooks } = form
  const home = meal.place === 'home'
  const planned = k.plans
    .filter(
      (p) =>
        p.date === meal.at.slice(0, 10) &&
        p.recipeId &&
        !isCooked(k, p) &&
        !cooks.some((c) => c.recipeId === p.recipeId),
    )
    .flatMap((p) => k.recipes.get(p.recipeId) ?? [])
  // 从菜谱点「记一次」进来时，今天已经记过的饭可以直接加进去
  const recent =
    dish && !saved
      ? k.diary
          .filter(
            (m) =>
              m.place === 'home' &&
              m.at.startsWith(today()) &&
              !k.byMeal.get(m.id)?.some((c) => c.recipeId === dish.id),
          )
          .slice(0, 3)
      : []

  const add = (choices: Choice[]) => {
    change((f) => {
      const quick: Recipe[] = []
      const recipes = choices.map((c) => {
        if (typeof c !== 'string') return c
        const recipe = newRecipe(c)
        quick.push(recipe)
        return recipe
      })
      return {
        ...f,
        quick: [...f.quick, ...quick],
        cooks: [...f.cooks, ...recipes.map((r) => newCook(f.meal, r, me, cooksFor(k, r)[0]?.source.id))],
      }
    })
    setPicking(false)
  }
  /** 在家做和出去吃之间切换：写过的菜名带过去，不用重写 */
  const setPlace = (place: Place) =>
    change((f) => {
      if (place !== 'home' && f.cooks.length)
        return {
          ...f,
          cooks: [],
          quick: [],
          meal: {
            ...f.meal,
            place,
            orders: [...new Set([...f.meal.orders, ...f.cooks.map((c) => c.recipeName)])],
            photos: [...new Set([...f.meal.photos, ...f.cooks.flatMap((c) => c.photos)])],
            note: [f.meal.note, ...f.cooks.flatMap((c) => [c.extra, c.nextTime])].filter(Boolean).join('\n'),
          },
        }
      if (place === 'home' && f.meal.orders.length) {
        const quick: Recipe[] = []
        const meal = { ...f.meal, place, orders: [], spot: '' }
        const added = f.meal.orders.map((name) => {
          const known = k.dishes.find((r) => r.name === name)
          if (!known) quick.push(newRecipe(name))
          return newCook(meal, known ?? quick.at(-1)!, me)
        })
        return { ...f, meal, quick, cooks: added }
      }
      return { ...f, meal: { ...f.meal, place, spot: place === 'home' ? '' : f.meal.spot } }
    })

  const submit = async () => {
    if (saving || draft.busy) return
    if (!meal.at) return showToast('时间还没填')
    if (!meal.photos.length && !cooks.length && !meal.note.trim() && !meal.orders.length && !meal.spot.trim())
      return showToast('放张照片，或者写一句再存')
    setSaving(true)
    try {
      const { before } = form
      const clean = { ...meal, spot: meal.spot.trim(), note: meal.note.trim() }
      const used = new Set(cooks.map((c) => c.recipeId))
      const tastes = Object.entries(form.scores).flatMap(([target, score]) => {
        const old = tasteOf(k, target, me)
        const alive = target === meal.id ? !home || !cooks.length : cooks.some((c) => c.id === target)
        return alive && (old?.score ?? 0) !== score ? [{ ...newTaste(target, meal.id, me, old), score }] : []
      })
      await save(
        [
          ...(same(before.meal, clean) ? [] : [clean]),
          ...form.quick.filter((r) => used.has(r.id)),
          // 只写这次改过的菜，另一部手机刚加的菜不受影响
          ...cooks.filter(
            (c) =>
              !same(
                before.cooks.find((o) => o.id === c.id),
                c,
              ),
          ),
          ...before.cooks
            .filter((old) => !cooks.some((c) => c.id === old.id))
            .map((c) => ({ ...c, deleted: 1 as const })),
          ...tastes,
        ],
        draft.photos,
      )
      await draft.finish()
      if (saved) {
        goBack()
        showToast('改好了')
      } else {
        go(`/meals/${meal.id}`, true)
        celebrate(
          ...(home && cooks.length ? PEOPLE.filter((p) => cooks.some((c) => c.chefs.includes(p))) : PEOPLE).map(
            (p) => k.avatars[p],
          ),
        )
      }
    } catch (e) {
      showToast(messageOf(e))
      setSaving(false)
    }
  }
  const remove = async () => {
    if (!saved) return
    try {
      const dishes = k.byMeal.get(saved.id) ?? []
      const tastes = [saved.id, ...dishes.map((c) => c.id)].flatMap((target) => k.tastes.get(target) ?? [])
      await save([saved, ...dishes, ...tastes].map((row) => ({ ...row, deleted: 1 as const })))
      await draft.finish()
      go('/', true)
      showToast('删掉了')
    } catch (e) {
      showToast(messageOf(e))
    }
  }
  const leave = () => (draft.touched ? setLeaving(true) : goBack())
  const drop = async () => {
    await draft.finish()
    goBack()
  }

  return (
    <form
      className="page pb-32"
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
    >
      <PageHeader title={saved ? '改这顿饭' : '记一顿'} back={saved ? `/meals/${saved.id}` : '/'} onBack={leave} />
      {draft.restored && (
        <p className="mb-3 flex items-center justify-between rounded-2xl bg-butter-soft px-4 py-2 text-[14px]">
          接着上次没写完的
          <button type="button" className="font-semibold" onClick={() => void draft.restart()}>
            重新开始
          </button>
        </p>
      )}
      {recent.length > 0 && (
        <div className="card mb-3 p-3">
          <p className="mb-2 text-[14px] text-mute">今天记过的，也可以加进去：</p>
          <div className="flex flex-wrap gap-2">
            {recent.map((m) => (
              <button
                type="button"
                key={m.id}
                className="chip"
                onClick={() => {
                  void draft.finish()
                  go(
                    `/meals/${m.id}/edit?${new URLSearchParams({ dish: dish!.id, source: query.get('source') ?? '' })}`,
                    true,
                  )
                }}
              >
                <Icon name={PERIOD_ICONS[m.period]} size={18} />
                {m.period} {dayjs(m.at).format('H:mm')}
              </button>
            ))}
          </div>
        </div>
      )}

      {meal.photos.length ? (
        <PhotoEditor
          ids={meal.photos}
          label="这顿的照片"
          first="封面"
          drafts={draft}
          onChange={(next) => change((f) => ({ ...f, meal: { ...f.meal, photos: next(f.meal.photos) } }))}
        />
      ) : (
        <PhotoInput
          label="拍照或选照片"
          disabled={draft.busy}
          onPick={async (files) => {
            const added = await draft.pick(files, { onError: showToast })
            change((f) => ({ ...f, meal: { ...f.meal, photos: added.map((p) => p.id) } }))
            void followPhotos(files, !form.ownTime)
          }}
          className="gingham press flex h-44 w-full flex-col items-center justify-center gap-2 rounded-[20px] border-[1.5px] border-ink"
        >
          <Icon name="camera" size={68} className={draft.busy ? 'animate-pulse' : undefined} />
          <span className="rounded-full bg-white/90 px-3 py-0.5 text-[15px] font-semibold">
            {draft.busy ? '正在处理…' : '拍一张，或者从相册选'}
          </span>
        </PhotoInput>
      )}

      <div className="mt-4 flex flex-col gap-3">
        <Segmented<Place>
          label="在哪儿吃的"
          value={meal.place}
          onChange={setPlace}
          options={PLACES.map((p) => ({
            value: p,
            label: (
              <>
                <Icon name={PLACE_INFO[p].icon} size={21} />
                {PLACE_INFO[p].label}
              </>
            ),
          }))}
        />
        <label className="field flex items-center justify-between !py-0">
          <span className="shrink-0 text-[15px] text-mute">时间</span>
          <input
            type="datetime-local"
            required
            aria-label="吃饭时间"
            value={meal.at}
            onChange={(e) => e.target.value && setTime(e.target.value.slice(0, 16), true)}
            className="num bare h-11 !w-auto text-right"
          />
        </label>
        <ChipStrip label="哪一顿">
          {PERIODS.filter((p) => p !== '加餐' || form.before.meal?.period === '加餐').map((p: Period) => (
            <button
              type="button"
              key={p}
              className="chip"
              aria-pressed={meal.period === p}
              onClick={() => change((f) => ({ ...f, ownPeriod: true, meal: { ...f.meal, period: p } }))}
            >
              <Icon name={PERIOD_ICONS[p]} size={19} />
              {p}
            </button>
          ))}
        </ChipStrip>
      </div>

      {home ? (
        <section className="mt-6">
          <SectionTitle
            right={
              cooks.length > 0 && (
                <button type="button" className="btn btn-small" onClick={() => setPicking(true)}>
                  <IconPlus size={17} />
                  加一道
                </button>
              )
            }
          >
            桌上的菜
          </SectionTitle>
          {planned.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2 text-[14px] text-mute">
              菜单上有：
              {planned.map((r) => (
                <button type="button" key={r.id} className="chip" onClick={() => add([r])}>
                  <IconPlus size={15} />
                  {r.name}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-3">
            {cooks.map((c) => (
              <CookCard
                key={c.id}
                cook={c}
                recipe={k.recipes.get(c.recipeId)}
                form={form}
                drafts={draft}
                change={(patch) => change((f) => ({ ...f, cooks: f.cooks.map((x) => (x.id === c.id ? patch(x) : x)) }))}
                onScore={(score) => change((f) => ({ ...f, scores: { ...f.scores, [c.id]: score } }))}
                onRemove={() => change((f) => ({ ...f, cooks: f.cooks.filter((x) => x.id !== c.id) }))}
              />
            ))}
            {!cooks.length && (
              <button type="button" onClick={() => setPicking(true)} className="btn w-full border-dashed">
                <IconPlus size={19} />
                做了什么菜
              </button>
            )}
          </div>
        </section>
      ) : (
        <section className="mt-6 flex flex-col gap-3">
          <SectionTitle>{meal.place === 'out' ? '哪家店' : '点的哪家'}</SectionTitle>
          <input
            className="field -mt-1"
            value={meal.spot}
            maxLength={80}
            aria-label="店名"
            placeholder="店名"
            onChange={(e) => setMeal({ spot: e.target.value })}
          />
          {spots.length > 0 && !meal.spot && (
            <ChipStrip label="去过的店">
              {spots.slice(0, 12).map((s) => (
                <button type="button" key={s} className="chip" onClick={() => setMeal({ spot: s })}>
                  {s}
                </button>
              ))}
            </ChipStrip>
          )}
          <OrderInput orders={meal.orders} onChange={(orders) => setMeal({ orders })} />
        </section>
      )}
      {(!home || !cooks.length) && (
        <div className="card mt-3 flex items-center gap-2 px-3 py-1.5">
          <Face id={me} size={32} />
          <PawsInput
            label="我给这顿打几分"
            score={form.scores[meal.id] ?? 0}
            onChange={(score) => change((f) => ({ ...f, scores: { ...f.scores, [meal.id]: score } }))}
          />
          <span className="text-[13px] text-mute">{SCORE_WORDS[form.scores[meal.id] ?? 0]}</span>
        </div>
      )}

      <section className="mt-6">
        <SectionTitle>想记住点什么</SectionTitle>
        <textarea
          className="field min-h-24 leading-relaxed"
          aria-label="想记住点什么"
          value={meal.note}
          onChange={(e) => setMeal({ note: e.target.value })}
          placeholder="第一次做红烧肉，居然成功了"
        />
      </section>
      {saved && (
        <button
          type="button"
          className="mx-auto mt-6 flex items-center gap-1.5 px-4 py-2 text-[15px] text-tomato-deep"
          onClick={() => setDeleting(true)}
        >
          <IconTrash size={18} />
          删掉这顿饭
        </button>
      )}

      <div className="dock">
        <button type="submit" className="btn btn-main w-full" disabled={saving || draft.busy}>
          {draft.busy ? '照片处理中…' : saving ? '正在保存…' : saved ? '保存' : '记好了'}
        </button>
      </div>

      {picking && (
        <DishPicker
          title="做了什么菜"
          action="加到这顿"
          taken={cooks.map((c) => c.recipeId)}
          suggested={planned}
          onClose={() => setPicking(false)}
          onDone={add}
        />
      )}
      {leaving && (
        <LeaveSheet
          onClose={() => setLeaving(false)}
          onSave={() => (setLeaving(false), void submit())}
          onKeep={goBack}
          onDrop={() => void drop()}
        />
      )}
      {deleting && saved && (
        <Confirm
          title="删掉这顿饭？"
          body={`${shortDate(saved.at)}的${saved.period}，照片、评分和当天的做菜记录都会删掉。菜谱会留着。`}
          action="删掉"
          onConfirm={() => void remove()}
          onClose={() => setDeleting(false)}
        />
      )}
    </form>
  )
}
