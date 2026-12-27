import {
  IconCheck,
  IconChevronDown,
  IconCircle,
  IconCircleCheckFilled,
  IconPlus,
  IconTrash,
  IconX,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useState, type FormEvent } from 'react'
import { useLocation, useSearch } from 'wouter'
import { PEOPLE, PERIODS, type Cook, type Meal, type Person, type Recipe } from '../../shared/model'
import { messageOf } from './api'
import { cooksFor, coverFor, matches, newCook, newMeal, newRecipe, shortDate, sourceName, sourceTab } from './kitchen'
import { PhotoPicker, useDraftPhotos, type DraftPhotos } from './Photos'
import { DishCover } from './Recipes'
import { save } from './sync'
import { Avatar, Modal, notify, Search, Top, useHome } from './ui'

function ChooseDishes({
  taken,
  close,
  done,
}: {
  taken: Set<string>
  close: () => void
  done: (items: Recipe[]) => void
}) {
  const { k } = useHome()
  const [query, setQuery] = useState('')
  const [selected, set] = useState<Recipe[]>([])
  const choices = k.dishes.filter((r) => matches(r, query))
  const name = query.trim()
  const canCreate = name && ![...k.dishes, ...selected].some((r) => r.name === name)
  function toggle(item: Recipe) {
    set((items) => (items.some((r) => r.id === item.id) ? items.filter((r) => r.id !== item.id) : [...items, item]))
  }
  return (
    <Modal title="这顿做了什么？" close={close}>
      <Search placeholder="搜菜谱，或输入新菜名" value={query} onChange={setQuery} />
      {selected.length > 0 && (
        <div className="chips wrap">
          {selected.map((r) => (
            <button className="chip" aria-pressed="true" key={r.id} type="button" onClick={() => toggle(r)}>
              {r.name}
              <IconX size={15} />
            </button>
          ))}
        </div>
      )}
      <div className="choices">
        {canCreate && (
          <button
            type="button"
            className="quick-create"
            onClick={() => {
              toggle(newRecipe(name))
              setQuery('')
            }}
            disabled={name.length > 80}
          >
            <IconPlus size={18} />
            {name.length > 80 ? '菜名最多 80 个字' : `新建「${name}」并选中`}
          </button>
        )}
        {choices.map((dish) => {
          const included = taken.has(dish.id)
          const active = included || selected.some((r) => r.id === dish.id)
          return (
            <button
              type="button"
              key={dish.id}
              disabled={included}
              aria-pressed={active}
              onClick={() => toggle(dish)}
              className="choice"
            >
              <span className="mini-cover">
                <DishCover id={coverFor(dish, cooksFor(k, dish))} name={dish.name} />
              </span>
              <span>
                {dish.name}
                {included && <small> 已在这顿饭里</small>}
              </span>
              {active ? <IconCircleCheckFilled className="accent" /> : <IconCircle />}
            </button>
          )
        })}
        {!k.dishes.length && !name && !selected.length && (
          <p className="hint">还没存过菜谱？输入菜名就可以建一道，做法以后再补。</p>
        )}
      </div>
      <button type="button" className="btn primary wide" disabled={!selected.length} onClick={() => done(selected)}>
        加入这顿饭{selected.length ? ` · ${selected.length} 道` : ''}
      </button>
    </Modal>
  )
}

const CHEFS: Person[][] = [[PEOPLE[0]], [PEOPLE[1]], [...PEOPLE]]
interface CookProps {
  recipe?: Recipe
  cook: Cook
  before?: Cook
  drafts: DraftPhotos
  change: (patch: Partial<Cook>) => void
  remove: () => void
}

function CookCard({ recipe, cook, before, drafts, change, remove }: CookProps) {
  const { k } = useHome()
  const previous = k.byRecipe.get(cook.recipeId)?.find((c) => c.id !== cook.id && c.at <= cook.at)
  const options = recipe?.sources ?? []
  const [expanded, setExpanded] = useState(!!cook.extra || !!cook.nextTime)
  const hasOriginal = before && cook.source === before.source
  function select(id: string) {
    change({ source: id === 'snapshot' ? before!.source : options.find((s) => s.id === id)! })
  }
  return (
    <article className="paper stack cook-card">
      <div className="row between">
        <h3>{cook.recipeName}</h3>
        <button
          type="button"
          className="icon-btn"
          disabled={drafts.busy}
          aria-label={`移除${cook.recipeName}`}
          onClick={remove}
        >
          <IconX size={19} />
        </button>
      </div>
      {!before && previous?.nextTime && (
        <p className="reminder prose">
          <b>上次提醒</b>
          {previous.nextTime}
        </p>
      )}
      <div className="segments" role="group" aria-label={`${cook.recipeName}谁做的`}>
        {CHEFS.map((ids) => (
          <button
            key={ids.join()}
            type="button"
            aria-pressed={cook.chefs.join() === ids.join()}
            onClick={() => change({ chefs: ids })}
          >
            {ids.length === 1 && <Avatar size={23} id={ids[0]} />}
            {ids.length === 2 ? '一起做' : k.names[ids[0]]}
          </button>
        ))}
      </div>
      {options.length > 1 || (before && recipe) ? (
        <label className="field">
          这次照着哪种做法
          <select value={hasOriginal ? 'snapshot' : cook.source.id} onChange={(e) => select(e.target.value)}>
            {before && <option value="snapshot">当时的做法 · {sourceName(before.source)}</option>}
            {options.map((s) => (
              <option value={s.id} key={s.id}>
                {sourceTab(s, options)}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="hint">{sourceName(cook.source)}</p>
      )}
      <PhotoPicker label="添加成品照" drafts={drafts} ids={cook.photos} onChange={(photos) => change({ photos })} />
      <button className="disclosure" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <span>额外步骤、下次提醒</span>
        <span>
          {dayjs(cook.at).format('HH:mm')}
          <IconChevronDown size={18} />
        </span>
      </button>
      {expanded && (
        <>
          <label className="field">
            做菜时间
            <input
              type="datetime-local"
              aria-label={`${cook.recipeName}做菜时间`}
              required
              value={cook.at}
              onChange={(e) => change({ at: e.target.value })}
            />
          </label>
          <label className="field">
            额外步骤或调整
            <textarea
              rows={2}
              placeholder="没改动就留空，例如出锅前多焖了 5 分钟"
              value={cook.extra}
              onChange={(e) => change({ extra: e.target.value })}
            />
          </label>
          <label className="field">
            下次提醒
            <textarea
              rows={2}
              placeholder="例如少放半勺糖，下次打开菜谱就能看到"
              value={cook.nextTime}
              onChange={(e) => change({ nextTime: e.target.value })}
            />
          </label>
        </>
      )}
    </article>
  )
}

export function MealEditor({ meal }: { meal?: Meal }) {
  const { k, me } = useHome()
  const [, navigate] = useLocation()
  const query = new URLSearchParams(useSearch())
  const initial = k.recipes.get(query.get('dish') ?? '')
  const [original] = useState(() => (meal ? (k.byMeal.get(meal.id) ?? []) : []))
  const [originalMeal] = useState(meal)
  const [entry, setEntry] = useState(() => originalMeal ?? newMeal())
  const [cooks, setCooks] = useState<Cook[]>(() => {
    if (initial && !original.some((c) => c.recipeId === initial.id)) {
      return [...original, newCook(entry, initial, me, query.get('source') ?? undefined)]
    }
    return original
  })
  const [quick, setQuick] = useState<Recipe[]>([])
  const [choosing, setChoosing] = useState(false)
  const [saving, setSaving] = useState(false)
  const drafts = useDraftPhotos()
  const busy = saving || drafts.busy
  const back = initial ? `/recipes/${initial.id}` : meal ? `/meals/${meal.id}` : '/meals'
  const [edited, setEdited] = useState(false)

  function patch(change: Partial<Meal>) {
    setEdited(true)
    setEntry((prev) => ({ ...prev, ...change }))
  }
  function changeTime(at: string) {
    setCooks((rows) => rows.map((c) => (c.at === entry.at ? { ...c, at } : c)))
    patch({ at })
  }
  function changeCook(id: string, change: Partial<Cook>) {
    setEdited(true)
    setCooks((rows) => rows.map((c) => (c.id === id ? { ...c, ...change } : c)))
  }
  function add(items: Recipe[]) {
    setEdited(true)
    setQuick((made) => [...made, ...items.filter((r) => !k.recipes.has(r.id))])
    setCooks((rows) => [...rows, ...items.map((r) => newCook(entry, r, me, cooksFor(k, r)[0]?.source.id))])
    setChoosing(false)
  }
  function drop(cook: Cook) {
    if (
      (cook.photos.length || cook.extra || cook.nextTime) &&
      !window.confirm(`从这顿饭移除「${cook.recipeName}」的记录？`)
    )
      return
    setEdited(true)
    setCooks((rows) => rows.filter((c) => c.id !== cook.id))
    setQuick((rows) => rows.filter((r) => r.id !== cook.recipeId))
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy || choosing) return
    if (!cooks.length) return setChoosing(true)
    if (!entry.at || cooks.some((c) => !c.at)) return notify('请填好这顿饭和每道菜的时间')
    setSaving(true)
    try {
      const removed = original
        .filter((old) => !cooks.some((c) => c.id === old.id))
        .map((c) => ({ ...c, deleted: 1 as const }))
      // 只写这部手机实际改动过的单菜，另一部手机同步来的新菜仍归在同一餐。
      const changed = cooks.filter((c) => !original.includes(c))
      await save([...(entry === originalMeal ? [] : [entry]), ...quick, ...changed, ...removed], drafts.images)
      navigate(`/meals/${entry.id}`, { replace: true })
      notify('这顿饭记好啦')
    } catch (error) {
      notify(messageOf(error))
      setSaving(false)
    }
  }
  async function remove() {
    if (!meal || !window.confirm('删除这顿饭和其中的单菜记录？菜谱会保留。')) return
    try {
      await save([meal, ...(k.byMeal.get(meal.id) ?? [])].map((row) => ({ ...row, deleted: 1 })))
      navigate('/meals', { replace: true })
    } catch (error) {
      notify(messageOf(error))
    }
  }

  return (
    <form onSubmit={submit} className="page editor">
      <Top title={meal ? '编辑这顿饭' : '记一顿'} back={back}>
        <button type="submit" className="btn primary small" disabled={busy}>
          <IconCheck size={18} />
          保存
        </button>
      </Top>
      {initial && !meal && !edited && k.diary.length > 0 && (
        <select
          aria-label="加入已有一顿饭"
          value=""
          disabled={busy}
          onChange={(e) => navigate(`/meals/${e.target.value}/edit?${query}`, { replace: true })}
        >
          <option value="" disabled>
            新记一顿，或把这道菜加入已有的一顿饭
          </option>
          {k.diary.map((m) => (
            <option value={m.id} key={m.id} disabled={k.byMeal.get(m.id)?.some((c) => c.recipeId === initial.id)}>
              {shortDate(m.at)} {m.period} {dayjs(m.at).format('HH:mm')} ·{' '}
              {k.byMeal
                .get(m.id)
                ?.map((c) => c.recipeName)
                .join('、')}
            </option>
          ))}
        </select>
      )}
      <section className="paper stack">
        <label className="field">
          开饭时间
          <input type="datetime-local" required value={entry.at} onChange={(e) => changeTime(e.target.value)} />
        </label>
        <div className="segments" role="group" aria-label="餐次">
          {PERIODS.map((p) => (
            <button type="button" key={p} aria-pressed={entry.period === p} onClick={() => patch({ period: p })}>
              {p}
            </button>
          ))}
        </div>
        <PhotoPicker ids={entry.photos} drafts={drafts} label="添加全桌照" onChange={(photos) => patch({ photos })} />
        <textarea
          aria-label="整桌备注"
          rows={2}
          placeholder="这一顿有什么想记住的？（选填）"
          value={entry.note}
          onChange={(e) => patch({ note: e.target.value })}
        />
      </section>
      <div className="row between section-heading">
        <h2>桌上的菜{cooks.length > 0 && ` · ${cooks.length}`}</h2>
        <button className="text-btn" type="button" onClick={() => setChoosing(true)} disabled={busy}>
          <IconPlus size={18} />
          添加菜品
        </button>
      </div>
      {!cooks.length && (
        <button type="button" className="choose-empty" onClick={() => setChoosing(true)}>
          <IconPlus size={24} />
          从菜谱选，或直接写菜名
        </button>
      )}
      {cooks.map((c) => (
        <CookCard
          key={c.id}
          recipe={k.recipes.get(c.recipeId)}
          cook={c}
          drafts={drafts}
          before={original.find((o) => o.id === c.id)}
          change={(v) => changeCook(c.id, v)}
          remove={() => drop(c)}
        />
      ))}
      {cooks.length > 0 && (
        <button disabled={busy} className="btn primary wide" type="submit">
          {saving ? '保存中…' : '记好这顿饭'}
        </button>
      )}
      {meal && (
        <button disabled={busy} type="button" className="delete-action" onClick={remove}>
          <IconTrash size={18} />
          删除这顿饭
        </button>
      )}
      {choosing && (
        <ChooseDishes taken={new Set(cooks.map((c) => c.recipeId))} close={() => setChoosing(false)} done={add} />
      )}
    </form>
  )
}
