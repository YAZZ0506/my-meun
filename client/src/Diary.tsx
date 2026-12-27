import { IconCalendar, IconChevronRight, IconEdit, IconPlus, IconToolsKitchen2 } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useState } from 'react'
import { Link } from 'wouter'
import type { Cook, Meal } from '../../shared/model'
import { chefsText, shortDate, sourceName } from './kitchen'
import { Album } from './Photos'
import { CookNotes, DishCover, OriginalLink, SourceBody } from './Recipes'
import { Avatar, Search, Top, useHome } from './ui'

function MealCard({ meal, dishes }: { meal: Meal; dishes: Cook[] }) {
  const chefs = [...new Set(dishes.flatMap((c) => c.chefs))]
  return (
    <Link className="meal-card" href={`/meals/${meal.id}`}>
      <div className="dish-cover">
        <DishCover id={meal.photos[0] ?? dishes.find((c) => c.photos.length)?.photos[0]} name="这顿饭" />
      </div>
      <div className="meal-caption">
        <div className="row between">
          <h2>
            {shortDate(meal.at)} · {meal.period}
          </h2>
          <span className="people">
            {chefs.map((id) => (
              <Avatar key={id} size={26} id={id} />
            ))}
          </span>
        </div>
        <p>{dishes.map((c) => c.recipeName).join('、') || '正在同步菜品'}</p>
        <div className="row between">
          <span>
            {dayjs(meal.at).format('HH:mm')} · {dishes.length} 道菜
          </span>
          <IconChevronRight size={17} />
        </div>
      </div>
    </Link>
  )
}

export function Diary() {
  const { k } = useHome()
  const [query, setQuery] = useState('')
  const [date, setDate] = useState('')
  const term = query.trim().toLowerCase()
  const visible = k.diary.filter((m) => {
    if (date && !m.at.startsWith(date)) return false
    const dishes = k.byMeal.get(m.id) ?? []
    return (
      !term ||
      [m.note, m.period, ...dishes.flatMap((c) => [c.recipeName, chefsText(k, c)])].some((s) =>
        s.toLowerCase().includes(term),
      )
    )
  })
  if (!k.diary.length)
    return (
      <section className="empty intro">
        <img className="empty-plate" src="/dish.svg" alt="" />
        <h1>记住一起做的第一顿饭</h1>
        <p>
          拍张全桌照，每道菜的做法和心得
          <br />
          也会一起收进菜谱。
        </p>
        <Link className="btn primary" href="/meals/new">
          <IconPlus size={20} />
          记一顿饭
        </Link>
      </section>
    )
  return (
    <section className="collection">
      <div className="page-heading">
        <h1>餐桌日记</h1>
        <label className={`date-filter ${date ? 'active' : ''}`}>
          <IconCalendar size={20} />
          {date ? shortDate(date) : '选日期'}
          <input type="date" aria-label="选择用餐日期" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      <Search placeholder="搜菜名、做饭人或备注" value={query} onChange={setQuery} />
      {date && (
        <button className="text-btn clear-date" onClick={() => setDate('')}>
          清除日期筛选
        </button>
      )}
      {visible.length ? (
        <div className="diary">
          {visible.map((m) => (
            <MealCard meal={m} key={m.id} dishes={k.byMeal.get(m.id) ?? []} />
          ))}
        </div>
      ) : (
        <div className="empty">
          <IconToolsKitchen2 size={40} />
          <p>没找到这顿饭</p>
          <button
            className="btn subtle"
            onClick={() => {
              setQuery('')
              setDate('')
            }}
          >
            看看所有记录
          </button>
        </div>
      )}
    </section>
  )
}

function CookDetail({ cook }: { cook: Cook }) {
  const { k } = useHome()
  const recipe = k.recipes.get(cook.recipeId)
  return (
    <section className="paper stack cook-detail">
      <div className="row between">
        <h2>{cook.recipeName}</h2>
        {recipe && (
          <Link className="text-btn" href={`/recipes/${recipe.id}`}>
            看菜谱
            <IconChevronRight size={17} />
          </Link>
        )}
      </div>
      <div className="row meta">
        <div className="people">
          {cook.chefs.map((id) => (
            <Avatar key={id} id={id} size={28} />
          ))}
        </div>
        <span>
          {chefsText(k, cook)} · {shortDate(cook.at)} {dayjs(cook.at).format('HH:mm')}
        </span>
      </div>
      <Album ids={cook.photos} label="成品照" />
      <CookNotes cook={cook} />
      <details>
        <summary>当时的做法 · {sourceName(cook.source)}</summary>
        <OriginalLink source={cook.source} />
        <SourceBody source={cook.source} />
      </details>
    </section>
  )
}

export function MealDetail({ meal }: { meal: Meal }) {
  const { k } = useHome()
  const dishes = k.byMeal.get(meal.id) ?? []
  return (
    <article className="page detail meal-detail">
      <Top title="餐桌日记" back="/meals">
        <Link className="icon-btn" href={`/meals/${meal.id}/edit`} aria-label="编辑这顿饭">
          <IconEdit size={22} />
        </Link>
      </Top>
      <Album ids={meal.photos} hero label="全桌照" />
      <div className="detail-heading">
        <h1>
          {shortDate(meal.at)}的{meal.period}
        </h1>
        <p className="hint">
          {dayjs(meal.at).format('YYYY.MM.DD · HH:mm')}　{dishes.length} 道菜
        </p>
        {meal.note && <p className="prose">{meal.note}</p>}
      </div>
      {dishes.map((c) => (
        <CookDetail key={c.id} cook={c} />
      ))}
      <Link className="btn subtle wide" href={`/meals/${meal.id}/edit`}>
        <IconPlus size={20} />
        加一道菜
      </Link>
    </article>
  )
}
