import {
  IconBookmarkPlus,
  IconBulb,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconMapPin,
  IconPencil,
  IconPlus,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { type ReactNode, useEffect, useState } from 'react'
import { type Cook, type Meal, PEOPLE, type Taste } from '@shared/model'
import { Icon } from '@/art/Art'
import { mealPhotos } from '@/components/cards'
import { SourceSummary } from '@/components/Method'
import { Gallery, Photo } from '@/components/photos'
import { Sheet } from '@/components/Sheet'
import { showToast } from '@/components/Toast'
import {
  DishCover,
  Face,
  Faces,
  NameArt,
  Paws,
  PawsInput,
  SCORE_WORDS,
  SectionTitle,
  scoreMood,
  useBack,
  useGo,
  useHome,
} from '@/components/ui'
import { messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import {
  chefsText,
  dayName,
  newRecipe,
  newTaste,
  PERIOD_ICONS,
  PLACE_INFO,
  shortDate,
  tasteOf,
  weekday,
} from '@/lib/kitchen'
import { save } from '@/lib/sync'

/** 悬在大图上面的返回和操作按钮；滚过大图后变成有底色的标题栏，不挡下面的字 */
export function FloatingBar({ back, title, children }: { back: string; title: string; children?: ReactNode }) {
  const goBack = useBack(back)
  const [solid, setSolid] = useState(false)
  useEffect(() => {
    const check = () => setSolid(window.scrollY > Math.min(window.innerWidth, 560) * 0.72)
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])
  return (
    <div className="pointer-events-none sticky top-0 z-20 -mx-4 h-0">
      <div
        className={cx(
          'flex items-center gap-3 px-3 pb-2 transition-colors [&>*]:pointer-events-auto',
          solid && 'border-b-[1.5px] border-ink bg-cream',
        )}
        style={{ paddingTop: 'max(8px, env(safe-area-inset-top))' }}
      >
        <RoundButton label="返回" onClick={goBack}>
          <IconChevronLeft size={24} stroke={2.1} className="-ml-0.5" />
        </RoundButton>
        <span
          aria-hidden={!solid}
          className={cx(
            'min-w-0 flex-1 truncate text-center text-[16px] font-semibold transition-opacity',
            !solid && 'opacity-0',
          )}
        >
          {title}
        </span>
        <div className="flex shrink-0 gap-2">{children}</div>
      </div>
    </div>
  )
}
export function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="press flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] border-ink bg-white"
    >
      {children}
    </button>
  )
}

async function rate(taste: Taste, patch: Partial<Taste>) {
  try {
    await save([{ ...taste, ...patch }])
  } catch (e) {
    showToast(messageOf(e))
  }
}

/** 两个人各打各的分：我的能点，对方的只看 */
function Ratings({ target, mealId }: { target: string; mealId: string }) {
  const { k, me } = useHome()
  const other = PEOPLE.find((p) => p !== me)!
  const mine = tasteOf(k, target, me)
  const theirs = tasteOf(k, target, other)
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-2">
        <Face id={me} size={34} mood={scoreMood(mine?.score ?? 0)} />
        <PawsInput
          label="我打几分"
          score={mine?.score ?? 0}
          size={24}
          onChange={(score) => void rate(newTaste(target, mealId, me, mine), { score })}
        />
        <span className="text-[13px] text-mute">{SCORE_WORDS[mine?.score ?? 0]}</span>
      </div>
      {theirs && theirs.score > 0 && (
        <div className="flex items-center gap-2">
          <Face id={other} size={34} mood={scoreMood(theirs.score)} />
          <Paws score={theirs.score} size={24} className="gap-2 px-1 py-1.5" />
          <span className="text-[13px] text-mute">{SCORE_WORDS[theirs.score]}</span>
        </div>
      )}
    </div>
  )
}

function CookCard({ cook, meal }: { cook: Cook; meal: Meal }) {
  const { k } = useHome()
  const go = useGo()
  const [open, setOpen] = useState(false)
  const recipe = k.recipes.get(cook.recipeId)
  return (
    <article className="card overflow-hidden">
      <div className="flex items-center gap-3 p-3">
        <span className="frame h-19 w-19 shrink-0">
          {cook.photos[0] ? (
            <Photo id={cook.photos[0]} alt={cook.recipeName} />
          ) : recipe ? (
            <DishCover recipe={recipe} />
          ) : (
            <NameArt name={cook.recipeName} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] leading-snug font-semibold">{cook.recipeName}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-[13px] text-mute">
            <Faces ids={cook.chefs} size={24} hat />
            {chefsText(k, cook.chefs)}做的
          </p>
        </div>
        {recipe && (
          <button type="button" className="btn btn-small !pr-2" onClick={() => go(`/recipes/${recipe.id}`)}>
            菜谱
            <IconChevronRight size={16} />
          </button>
        )}
      </div>
      <div className="border-t border-dashed border-dash px-3 py-2">
        <Ratings target={cook.id} mealId={meal.id} />
      </div>
      {(cook.extra || cook.nextTime) && (
        <div className="flex flex-col gap-2 border-t border-dashed border-dash px-4 py-3 text-[15px] leading-relaxed">
          {cook.extra && (
            <p className="whitespace-pre-wrap">
              <span className="mr-2 text-[13px] text-mute">这次</span>
              {cook.extra}
            </p>
          )}
          {cook.nextTime && (
            <p className="flex gap-2 rounded-xl bg-butter-soft px-3 py-2 whitespace-pre-wrap">
              <IconBulb size={19} className="mt-0.5 shrink-0" />
              <span>下次：{cook.nextTime}</span>
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between border-t border-dashed border-dash px-4 py-2.5 text-[14px] text-mute"
      >
        当时照着做的
        <IconChevronDown size={18} className={cx('transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="bg-cream px-3 pt-1 pb-4">
          <SourceSummary source={cook.source} />
        </div>
      )}
    </article>
  )
}

/** 吃完说一句：两个人各一条 */
function Words({ meal }: { meal: Meal }) {
  const { k, me } = useHome()
  const [text, setText] = useState<string>()
  const mine = tasteOf(k, meal.id, me)
  const said = PEOPLE.map((p) => ({ p, text: tasteOf(k, meal.id, p)?.text ?? '' })).filter((x) => x.text)
  return (
    <section>
      <SectionTitle
        right={
          <button type="button" className="btn btn-small" onClick={() => setText(mine?.text ?? '')}>
            {mine?.text ? '改我的' : '我来说'}
          </button>
        }
      >
        吃完说一句
      </SectionTitle>
      {said.length ? (
        <ul className="flex flex-col gap-2.5">
          {said.map(({ p, text }) => (
            <li key={p} className={cx('flex items-end gap-2', p === me && 'flex-row-reverse')}>
              <Face id={p} size={40} mood={scoreMood(tasteOf(k, meal.id, p)?.score || 4)} />
              <p
                className={cx(
                  'card max-w-[78%] px-3.5 py-2 text-[15px] leading-relaxed whitespace-pre-wrap',
                  p === me ? '!rounded-br-md !bg-butter-soft' : '!rounded-bl-md',
                )}
              >
                {text}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-mute">好不好吃、聊了什么，留一句给以后看。</p>
      )}
      {text !== undefined && (
        <Sheet
          title="吃完说一句"
          onClose={() => setText(undefined)}
          footer={
            <button
              type="button"
              className="btn btn-main w-full"
              onClick={() => {
                void rate(newTaste(meal.id, meal.id, me, mine), { text: text.trim() })
                setText(undefined)
              }}
            >
              说好了
            </button>
          }
        >
          <textarea
            className="field min-h-28 leading-relaxed"
            autoFocus
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="比如 今天的汤特别鲜，喝了三碗"
            aria-label="我想说的"
          />
        </Sheet>
      )}
    </section>
  )
}

function Orders({ meal }: { meal: Meal }) {
  const { k } = useHome()
  const [busy, setBusy] = useState(false)
  if (!meal.orders.length) return null
  const want = async (name: string) => {
    setBusy(true)
    try {
      await save([{ ...newRecipe(name), wanted: true, tags: meal.spot ? [meal.spot.slice(0, 24)] : [] }])
      showToast(`「${name}」放进想做里了`)
    } catch (e) {
      showToast(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <SectionTitle>点了这些</SectionTitle>
      <ul className="card rows overflow-hidden">
        {meal.orders.map((name) => {
          const saved = k.dishes.some((r) => r.name === name)
          return (
            <li key={name} className="flex items-center gap-3 py-2 pr-3 pl-2.5">
              <span className="frame h-12 w-12 shrink-0 !rounded-xl">
                <NameArt name={name} />
              </span>
              <span className="min-w-0 flex-1 text-[15px]">{name}</span>
              {saved ? (
                <span className="text-[13px] text-mute">菜谱里有了</span>
              ) : (
                <button type="button" className="btn btn-small" disabled={busy} onClick={() => void want(name)}>
                  <IconBookmarkPlus size={17} />
                  想在家做
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default function MealDetail({ meal }: { meal: Meal }) {
  const { k } = useHome()
  const go = useGo()
  const dishes = k.byMeal.get(meal.id) ?? []
  const photos = mealPhotos(meal, dishes)
  const date = meal.at.slice(0, 10)
  const name = dayName(date)
  const edit = () => go(`/meals/${meal.id}/edit`)
  return (
    <article className="page">
      <FloatingBar back="/" title={`${name === shortDate(date) ? name : `${name}的`}${meal.period}`}>
        <RoundButton label="编辑这顿饭" onClick={edit}>
          <IconPencil size={20} />
        </RoundButton>
      </FloatingBar>
      <div className="-mx-4 border-b-[1.5px] border-ink">
        {photos.length ? (
          <Gallery
            ids={photos}
            alt={`${shortDate(meal.at)}的${meal.period}`}
            ratio="aspect-square max-h-[62dvh] w-full"
          />
        ) : (
          <div className="gingham flex items-end justify-center pt-16 pb-7">
            <Icon name={PERIOD_ICONS[meal.period]} size={92} />
          </div>
        )}
      </div>
      <div className="mt-4 flex flex-col gap-6">
        <header>
          <h1 className="flex items-center gap-2 text-[24px] font-bold">
            {name === shortDate(date) ? '' : name}
            {meal.period}
          </h1>
          <p className="num mt-0.5 text-[14px] text-mute">
            {dayjs(meal.at).format('YYYY 年 M 月 D 日')} {weekday(date)} {dayjs(meal.at).format('H:mm')}
          </p>
          {meal.place !== 'home' && (
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border-[1.5px] border-ink bg-white px-3 py-1 text-[14px]">
              <IconMapPin size={16} />
              {meal.spot || PLACE_INFO[meal.place].label}
              {meal.spot && meal.place === 'takeout' && <span className="text-mute">外卖</span>}
            </p>
          )}
          {meal.note && <p className="mt-3 text-[16px] leading-[1.8] whitespace-pre-wrap">{meal.note}</p>}
        </header>

        {(meal.place !== 'home' || !dishes.length) && (
          <section className="card px-3 py-2">
            <Ratings target={meal.id} mealId={meal.id} />
          </section>
        )}
        <Orders meal={meal} />
        {dishes.length > 0 && (
          <section>
            <SectionTitle>桌上的菜</SectionTitle>
            <div className="flex flex-col gap-3">
              {dishes.map((c) => (
                <CookCard key={c.id} cook={c} meal={meal} />
              ))}
            </div>
          </section>
        )}
        {meal.place === 'home' && (
          <button type="button" className="btn -mt-3 border-dashed" onClick={() => go(`/meals/${meal.id}/edit?add=1`)}>
            <IconPlus size={19} />
            {dishes.length ? '还有一道菜' : '写上做了什么菜'}
          </button>
        )}
        <Words meal={meal} />
      </div>
    </article>
  )
}
