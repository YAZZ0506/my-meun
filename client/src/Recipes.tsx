import {
  IconArrowUpRight,
  IconBookmark,
  IconBookmarkFilled,
  IconChefHat,
  IconChevronRight,
  IconEdit,
  IconPlus,
  IconToolsKitchen2,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useState } from 'react'
import { Link } from 'wouter'
import type { Cook, Recipe, Source } from '../../shared/model'
import { PLATFORMS } from '../../shared/sources'
import { messageOf } from './api'
import { chefsText, cooksFor, coverFor, matches, shortDate, sourceName, sourceTab } from './kitchen'
import { Album, PhotoImage } from './Photos'
import { save } from './sync'
import { Avatar, notify, Search, Top, useHome } from './ui'

function Bookmark({ dish }: { dish: Recipe }) {
  return (
    <button
      className={`icon-btn bookmark ${dish.wanted ? 'on' : ''}`}
      aria-label={`${dish.name}想做`}
      aria-pressed={dish.wanted}
      onClick={() => {
        void save([{ ...dish, wanted: !dish.wanted }]).catch((e) => notify(messageOf(e)))
      }}
    >
      {dish.wanted ? <IconBookmarkFilled size={21} /> : <IconBookmark size={21} />}
    </button>
  )
}

export function DishCover({ id, name }: { id?: string; name: string }) {
  return id ? <PhotoImage id={id} alt={name} /> : <img src="/dish.svg" alt="" />
}

function RecipeCard({ dish }: { dish: Recipe }) {
  const { k } = useHome()
  const history = cooksFor(k, dish)
  const last = history[0]
  return (
    <article className="recipe-card">
      <Link href={`/recipes/${dish.id}`}>
        <div className="dish-cover">
          <DishCover id={coverFor(dish, history)} name={dish.name} />
        </div>
        <div className="recipe-caption">
          <h2>{dish.name}</h2>
          <p>
            {last
              ? `做过 ${history.length} 次 · ${shortDate(last.at)}`
              : dish.tags[0] || PLATFORMS[dish.sources[0].platform]}
          </p>
          {last?.nextTime && <p className="memo">下次：{last.nextTime}</p>}
        </div>
      </Link>
      <Bookmark dish={dish} />
    </article>
  )
}

export function Recipes() {
  const { k } = useHome()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | 'wanted' | 'cooked'>('all')
  const [tag, setTag] = useState('')
  if (!k.dishes.length)
    return (
      <section className="empty intro">
        <img className="scene" src="/kitchen-scene.svg" alt="" />
        <h1>第一道菜，想存什么？</h1>
        <p>
          贴上小红书、抖音链接，或从截图识别做法。
          <br />
          家里常做的菜，只写菜名也能存。
        </p>
        <Link className="btn primary" href="/recipes/new">
          <IconPlus size={21} />
          存第一道菜
        </Link>
      </section>
    )
  const tags = [...new Set(k.dishes.flatMap((r) => r.tags))]
  const selectedTag = tags.includes(tag) ? tag : ''
  const visible = k.dishes.filter(
    (r) =>
      (filter === 'all' || (filter === 'wanted' ? r.wanted : k.byRecipe.has(r.id))) &&
      (!selectedTag || r.tags.includes(selectedTag)) &&
      matches(r, query),
  )
  if (filter === 'cooked') visible.sort((a, b) => cooksFor(k, b)[0].at.localeCompare(cooksFor(k, a)[0].at))
  return (
    <section className="collection">
      <div className="page-heading">
        <h1>我们的菜谱</h1>
        <Link className="btn primary small" href="/recipes/new">
          <IconPlus size={19} />
          存菜谱
        </Link>
      </div>
      <Search value={query} onChange={setQuery} placeholder="搜菜名、食材、标签或来源" />
      <div className="filter-row">
        <div className="chips">
          <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>
            全部 {k.dishes.length}
          </button>
          <button className="chip" aria-pressed={filter === 'wanted'} onClick={() => setFilter('wanted')}>
            <IconBookmark size={16} />
            想做
          </button>
          <button className="chip" aria-pressed={filter === 'cooked'} onClick={() => setFilter('cooked')}>
            最近做过
          </button>
        </div>
        {tags.length > 0 && (
          <select aria-label="按标签筛选" value={selectedTag} onChange={(e) => setTag(e.target.value)}>
            <option value="">全部标签</option>
            {tags.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        )}
      </div>
      {visible.length ? (
        <div className="recipe-grid">
          {visible.map((dish) => (
            <RecipeCard key={dish.id} dish={dish} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <IconChefHat size={44} />
          <h2>{filter === 'wanted' ? '还没有匹配的想做菜谱' : '没找到这样的菜'}</h2>
          <button
            className="btn subtle"
            onClick={() => {
              setFilter('all')
              setTag('')
              setQuery('')
            }}
          >
            看全部菜谱
          </button>
        </div>
      )}
    </section>
  )
}

export function OriginalLink({ source }: { source: Source }) {
  if (!source.url) return null
  return (
    <a className="text-btn" href={source.url} rel="noopener noreferrer" target="_blank">
      打开原帖
      <IconArrowUpRight size={17} />
    </a>
  )
}

export function SourceBody({ source }: { source: Source }) {
  const { ingredients, steps, screens, url } = source
  if (!steps && !ingredients && !screens.length) return url ? null : <p className="hint">还没写下具体做法</p>
  return (
    <div className="source-body">
      {ingredients && (
        <div>
          <h3>食材与用量</h3>
          <p className="prose">{ingredients}</p>
        </div>
      )}
      {steps && (
        <div>
          <h3>做法步骤</h3>
          <p className="prose">{steps}</p>
        </div>
      )}
      {screens.length > 0 && (
        <div className="screens">
          <h3>原始截图</h3>
          <Album ids={screens} label="做法截图" />
        </div>
      )}
    </div>
  )
}

export function CookNotes({ cook }: { cook: Cook }) {
  return (
    <>
      {cook.extra && (
        <p className="prose">
          <b>这次调整</b>
          {cook.extra}
        </p>
      )}
      {cook.nextTime && (
        <p className="prose reminder">
          <b>下次记得</b>
          {cook.nextTime}
        </p>
      )}
    </>
  )
}

function HistoryEntry({ cook }: { cook: Cook }) {
  const { k } = useHome()
  const meal = k.meals.get(cook.mealId)!
  return (
    <div className="history-entry">
      <Link className="row between" href={`/meals/${meal.id}`}>
        <span>
          <strong>
            {shortDate(cook.at)} · {meal.period} {dayjs(cook.at).format('HH:mm')}
          </strong>
          <span className="byline">
            {chefsText(k, cook)} · {sourceName(cook.source)}
          </span>
        </span>
        <span className="text-btn">
          看整桌
          <IconChevronRight size={17} />
        </span>
      </Link>
      <Album ids={cook.photos} label="成品照" />
      <CookNotes cook={cook} />
    </div>
  )
}

export function RecipeDetails({ recipe }: { recipe: Recipe }) {
  const { k } = useHome()
  const history = cooksFor(k, recipe)
  const last = history[0]
  const [sourceId, setSourceId] = useState(last?.source.id)
  const selected = recipe.sources.find((s) => s.id === sourceId) ?? recipe.sources[0]
  return (
    <article className="page detail">
      <Top title="菜谱" back="/">
        <Bookmark dish={recipe} />
        <Link className="icon-btn" href={`/recipes/${recipe.id}/edit`} aria-label="编辑菜谱">
          <IconEdit size={22} />
        </Link>
      </Top>
      <Album ids={recipe.photos} label="菜品照片" hero />
      <div className="detail-heading">
        <h1>{recipe.name}</h1>
        {recipe.tags.length > 0 && (
          <div className="tags">
            {recipe.tags.map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </div>
        )}
      </div>
      {last && (
        <section className="last-time">
          <div className="row">
            <div className="people">
              {last.chefs.map((id) => (
                <Avatar id={id} key={id} size={30} />
              ))}
            </div>
            <strong>上次是{chefsText(k, last)}做的</strong>
            <span className="hint">{shortDate(last.at)}</span>
          </div>
          <div className={`last-content ${last.photos.length === 1 ? 'single' : ''}`}>
            <Album ids={last.photos} label="上次成品" />
            <div>
              <p className="hint">{sourceName(last.source)}</p>
              <CookNotes cook={last} />
            </div>
          </div>
        </section>
      )}
      <section className="paper stack">
        <div className="row between">
          <h2>来源与做法</h2>
          <OriginalLink source={selected} />
        </div>
        {recipe.sources.length > 1 ? (
          <div className="chips wrap">
            {recipe.sources.map((s) => (
              <button key={s.id} className="chip" aria-pressed={s.id === selected.id} onClick={() => setSourceId(s.id)}>
                {sourceTab(s, recipe.sources)}
              </button>
            ))}
          </div>
        ) : (
          <p className="hint">{sourceName(selected)}</p>
        )}
        <SourceBody source={selected} />
      </section>
      {history.length > 0 && (
        <section className="paper">
          <h2>做过 {history.length} 次</h2>
          {history.map((cook) => (
            <HistoryEntry key={cook.id} cook={cook} />
          ))}
        </section>
      )}
      <div className="bottom-action">
        <Link className="btn primary wide" href={`/meals/new?dish=${recipe.id}&source=${selected.id}`}>
          <IconToolsKitchen2 size={21} />
          {last ? '再做一次' : '记一次做菜'}
        </Link>
      </div>
    </article>
  )
}
