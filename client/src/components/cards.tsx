import { IconBookmark, IconBookmarkFilled, IconMapPin } from '@tabler/icons-react'
import dayjs from 'dayjs'
import type { Cook, Meal, Recipe } from '@shared/model'
import { Icon } from '@/art/Art'
import { messageOf } from '@/lib/api'
import { minutesText } from '@/lib/cooktext'
import { cx } from '@/lib/cx'
import { type Kitchen, ago, chefsOf, cooksFor, minutesOf, PERIOD_ICONS, PLACE_INFO, scoreOf } from '@/lib/kitchen'
import { save } from '@/lib/sync'
import { Collage } from './photos'
import { showToast } from './Toast'
import { DishCover, Faces, NameArt, Paws, useGo, useHome } from './ui'

/** 一顿饭的全部照片：全桌照在前，每道菜的成品在后 */
export const mealPhotos = (meal: Meal, dishes: Cook[]) => [
  ...new Set([...meal.photos, ...dishes.flatMap((c) => c.photos)]),
]

export const mealNames = (meal: Meal, dishes: Cook[]) => [...dishes.map((c) => c.recipeName), ...meal.orders]

/** 两个人给这顿饭（和里面每道菜）打分的平均 */
export function mealScore(k: Kitchen, meal: Meal, dishes: Cook[]) {
  const scores = [meal.id, ...dishes.map((c) => c.id)].flatMap((id) => k.tastes.get(id) ?? []).filter((t) => t.score)
  return scores.length ? scores.reduce((sum, t) => sum + t.score, 0) / scores.length : 0
}

export function PeriodBadge({ meal }: { meal: Meal }) {
  return (
    <span className="num inline-flex items-center gap-1 rounded-full border-[1.5px] border-ink bg-white py-0.5 pr-2.5 pl-1.5 text-[13px] font-medium">
      <Icon name={PERIOD_ICONS[meal.period]} size={18} />
      {meal.period} {dayjs(meal.at).format('H:mm')}
    </span>
  )
}

export function MealCard({ meal }: { meal: Meal }) {
  const { k } = useHome()
  const go = useGo()
  const dishes = k.byMeal.get(meal.id) ?? []
  const photos = mealPhotos(meal, dishes)
  const names = mealNames(meal, dishes)
  const score = mealScore(k, meal, dishes)
  const chefs = meal.place === 'home' ? chefsOf(dishes) : []
  const title = names.join('、') || meal.spot || `${PLACE_INFO[meal.place].label}的${meal.period}`

  const caption = (
    <>
      <span className="flex items-start gap-3">
        <span className="line-clamp-2 min-w-0 flex-1 text-[16px] leading-snug font-semibold">{title}</span>
        {chefs.length > 0 && <Faces ids={chefs} size={27} hat />}
      </span>
      {(meal.place !== 'home' || score > 0) && (
        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-mute">
          {meal.place !== 'home' && (
            <span className="inline-flex items-center gap-1">
              {meal.place === 'takeout' ? <Icon name="scooter" size={17} /> : <IconMapPin size={15} />}
              {meal.spot || PLACE_INFO[meal.place].label}
            </span>
          )}
          {score > 0 && <Paws score={score} />}
        </span>
      )}
      {meal.note && <span className="mt-1 line-clamp-2 block text-[14px] leading-relaxed text-mute">{meal.note}</span>}
    </>
  )

  if (!photos.length)
    return (
      <button
        type="button"
        onClick={() => go(`/meals/${meal.id}`)}
        className="card press flex w-full items-stretch overflow-hidden text-left"
      >
        <span className="flex w-26 shrink-0 border-r-[1.5px] border-ink">
          {dishes[0] || names[0] ? (
            <NameArt name={names[0]} recipe={dishes[0] && k.recipes.get(dishes[0].recipeId)} />
          ) : (
            <span className="gingham flex h-full w-full items-center justify-center">
              <Icon name={PERIOD_ICONS[meal.period]} size={52} />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1 px-3.5 py-3">
          <PeriodBadge meal={meal} />
          <span className="mt-1.5 block">{caption}</span>
        </span>
      </button>
    )
  return (
    <button
      type="button"
      onClick={() => go(`/meals/${meal.id}`)}
      className="card press block w-full overflow-hidden text-left"
    >
      <span className="relative block border-b-[1.5px] border-ink">
        <Collage ids={photos} alt={title} />
        <span className="absolute top-2.5 left-2.5">
          <PeriodBadge meal={meal} />
        </span>
      </span>
      <span className="block px-3.5 pt-2.5 pb-3">{caption}</span>
    </button>
  )
}

export function WantButton({ recipe, className, size = 20 }: { recipe: Recipe; className?: string; size?: number }) {
  return (
    <button
      type="button"
      aria-label={recipe.wanted ? `${recipe.name}，已标成想做` : `想做${recipe.name}`}
      aria-pressed={recipe.wanted}
      onClick={(e) => {
        e.stopPropagation()
        save([{ ...recipe, wanted: !recipe.wanted }]).then(
          () => showToast(recipe.wanted ? '不标想做了' : '标成想做啦'),
          (err) => showToast(messageOf(err)),
        )
      }}
      className={cx('press flex items-center justify-center', className)}
    >
      {recipe.wanted ? (
        <IconBookmarkFilled size={size} className="text-tomato" style={{ stroke: '#4A3B33', strokeWidth: 1.6 }} />
      ) : (
        <IconBookmark size={size} stroke={1.9} />
      )}
    </button>
  )
}

export function RecipeCard({ recipe }: { recipe: Recipe }) {
  const { k } = useHome()
  const go = useGo()
  const cooks = cooksFor(k, recipe)
  const score = scoreOf(k, recipe)
  const minutes = minutesOf(recipe)
  return (
    <article className="relative min-w-0 [contain-intrinsic-size:auto_230px] [content-visibility:auto]">
      <button type="button" onClick={() => go(`/recipes/${recipe.id}`)} className="press block w-full text-left">
        <span className="frame block aspect-square !rounded-[20px]">
          <DishCover recipe={recipe} />
        </span>
        <span className="mt-1.5 block truncate px-0.5 text-[15px] font-semibold">{recipe.name}</span>
        <span className="flex h-5 items-center gap-1.5 px-0.5 text-[12px] text-mute">
          {score > 0 && <Paws score={score} size={13} />}
          <span className="min-w-0 flex-1 truncate">
            {cooks.length ? (score > 0 ? `${cooks.length} 次` : `${ago(cooks[0].at)}做过`) : '还没做过'}
          </span>
          {minutes > 0 && <span className="num shrink-0">{minutesText(minutes)}</span>}
        </span>
      </button>
      <WantButton
        recipe={recipe}
        className="absolute top-1.5 right-1.5 h-9 w-9 rounded-full border-[1.5px] border-ink bg-white"
        size={19}
      />
    </article>
  )
}
