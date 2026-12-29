import {
  IconArrowUpRight,
  IconBulb,
  IconCalendarPlus,
  IconChevronRight,
  IconCopy,
  IconPencil,
  IconReportSearch,
  IconShoppingCartPlus,
  IconToolsKitchen2,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useEffect, useState } from 'react'
import { scaleAmount } from '@shared/amounts'
import { PEOPLE, type Recipe, type Source } from '@shared/model'
import { Icon } from '@/art/Art'
import { WantButton } from '@/components/cards'
import { IngredientList, PlatformBadge, StepList } from '@/components/Method'
import { Gallery, Photo, Strip } from '@/components/photos'
import { ReviewSheet, type ReviewTarget } from '@/components/ReviewSheet'
import { Sheet } from '@/components/Sheet'
import { showToast } from '@/components/Toast'
import {
  ChipStrip,
  Face,
  Faces,
  NameArt,
  Paws,
  SectionTitle,
  scoreMood,
  Stepper,
  useGo,
  useHome,
} from '@/components/ui'
import { messageOf } from '@/lib/api'
import { minutesText } from '@/lib/cooktext'
import {
  ago,
  chefsText,
  cooksFor,
  courseOf,
  cookPhotos,
  coverOf,
  isBlank,
  nearDay,
  newItem,
  newPlan,
  planName,
  scoreOf,
  shortDate,
  sourceName,
  sourceTab,
  tasteOf,
  today,
} from '@/lib/kitchen'
import { courseInfo, iconForTag } from '@/lib/presets'
import { save } from '@/lib/sync'
import { FloatingBar, RoundButton } from './MealDetail'

/** 排进哪天的菜单 */
export function PlanSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const { k, me } = useHome()
  const days = Array.from({ length: 7 }, (_, i) => dayjs(today()).add(i, 'day').format('YYYY-MM-DD'))
  const pick = async (date: string) => {
    try {
      await save([newPlan(date, recipe, me)])
      showToast(`${nearDay(date)}的菜单加上了${recipe.name}`)
      onClose()
    } catch (e) {
      showToast(messageOf(e))
    }
  }
  return (
    <Sheet title="哪天吃" onClose={onClose}>
      <ul className="card rows overflow-hidden">
        {days.map((date) => {
          const plans = k.plans.filter((p) => p.date === date)
          return (
            <li key={date}>
              <button
                type="button"
                onClick={() => void pick(date)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left"
              >
                <span className="w-24 shrink-0 text-[16px] font-medium">
                  {nearDay(date)}{' '}
                  <span className="num text-[13px] font-normal text-mute">{dayjs(date).format('M/D')}</span>
                </span>
                <span className="min-w-0 flex-1 truncate text-right text-[13px] text-mute">
                  {plans.map((p) => planName(k, p)).join('、') || '还空着'}
                </span>
                <IconChevronRight size={18} className="shrink-0 text-faint" />
              </button>
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

function asText(recipe: Recipe, source: Source, factor: number, servings: number) {
  const lines = [recipe.name, [`${servings} 人份`, minutesText(source.minutes)].filter(Boolean).join(' · ')]
  if (source.ingredients.length)
    lines.push(
      '',
      '食材',
      ...source.ingredients.map((i) =>
        `${i.group ? `[${i.group}] ` : ''}${i.name} ${scaleAmount(i.amount, factor)}`.trim(),
      ),
    )
  if (source.steps.length) lines.push('', '做法', ...source.steps.map((s, i) => `${i + 1}. ${s.text}`))
  if (source.tips) lines.push('', '小贴士', source.tips)
  if (source.url) lines.push('', source.url)
  return lines.join('\n')
}

async function shareText(text: string) {
  if (navigator.share) {
    await navigator.share({ text }).catch(() => {})
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    showToast('做法复制好了')
  } catch {
    // http 下没有剪贴板接口，用老办法
    const box = document.createElement('textarea')
    box.value = text
    box.style.cssText = 'position:fixed;opacity:0'
    document.body.append(box)
    box.select()
    const ok = document.execCommand('copy')
    box.remove()
    showToast(ok ? '做法复制好了' : '这个浏览器不让复制')
  }
}

/** 做过的每一次，按时间排成一排照片 */
function History({ recipe }: { recipe: Recipe }) {
  const { k } = useHome()
  const go = useGo()
  const cooks = cooksFor(k, recipe)
  if (!cooks.length) return null
  return (
    <section>
      <SectionTitle>做过 {cooks.length} 次</SectionTitle>
      <div className="strip -mx-4 gap-3 px-4">
        {cooks.map((c) => {
          const scores = PEOPLE.map((p) => tasteOf(k, c.id, p)?.score ?? 0).filter(Boolean)
          const [photo] = cookPhotos(k, c)
          return (
            <button
              type="button"
              key={c.id}
              onClick={() => go(`/meals/${c.mealId}`)}
              className="press w-32 shrink-0 text-left"
            >
              <span className="frame block aspect-square">
                {photo ? (
                  <Photo id={photo} alt={`${shortDate(c.at)}做的${c.recipeName}`} />
                ) : (
                  <NameArt name={recipe.name} recipe={recipe} className="opacity-60" />
                )}
              </span>
              <span className="mt-1 flex items-center justify-between">
                <span className="num text-[13px] font-medium">{shortDate(c.at)}</span>
                <Faces ids={c.chefs} size={20} />
              </span>
              {scores.length > 0 ? (
                <Paws score={scores.reduce((a, b) => a + b, 0) / scores.length} size={13} />
              ) : (
                <span className="text-[12px] text-mute">{chefsText(k, c.chefs)}做的</span>
              )}
              {(c.extra || c.nextTime) && (
                <span className="line-clamp-2 text-[12px] leading-snug text-mute">{c.extra || c.nextTime}</span>
              )}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export default function RecipeDetail({ recipe }: { recipe: Recipe }) {
  const { k, me } = useHome()
  const go = useGo()
  const cooks = cooksFor(k, recipe)
  const last = cooks[0]
  const [sourceId, setSourceId] = useState(
    () => new URLSearchParams(window.location.search).get('source') ?? last?.source.id,
  )
  const source = recipe.sources.find((s) => s.id === sourceId) ?? recipe.sources[0]
  const [servings, setServings] = useState(source.servings)
  const [ready, setReady] = useState(new Set<string>())
  const [planning, setPlanning] = useState(false)
  const [review, setReview] = useState<ReviewTarget>()
  useEffect(() => {
    setServings(source.servings)
    setReady(new Set())
  }, [source.id, source.servings])

  const factor = servings / source.servings
  const course = courseInfo(courseOf(recipe))
  const cover = coverOf(k, recipe)
  const photos = recipe.photos.length ? recipe.photos : cover ? [cover] : []
  const reminder = cooks.find((c) => c.nextTime)
  const blank = isBlank(source)
  const place = { dish: recipe.name, href: `/recipes/${recipe.id}` }
  const edit = () => go(`/recipes/${recipe.id}/edit`)
  const record = `/meals/new?${new URLSearchParams({ dish: recipe.id, source: source.id })}`

  const shop = async () => {
    // 已经打勾备好的不用买
    const need = source.ingredients.filter((i) => !ready.has(i.name) && !/^水$|清水|开水|温水/.test(i.name))
    if (!need.length) return showToast('食材都齐了，不用买')
    try {
      const first = Date.now()
      await save(
        need.map((i, n) => ({
          ...newItem(i.name, scaleAmount(i.amount, factor), me, recipe.name),
          createdAt: first + n,
        })),
      )
      showToast(`${need.length} 样加进买菜清单`, { label: '去看', run: () => go('/menu?tab=shop') })
    } catch (e) {
      showToast(messageOf(e))
    }
  }

  return (
    <article className="page pb-32">
      <FloatingBar back="/recipes" title={recipe.name}>
        <WantButton recipe={recipe} className="h-10 w-10 rounded-full border-[1.5px] border-ink bg-white" />
        <RoundButton label="编辑菜谱" onClick={edit}>
          <IconPencil size={20} />
        </RoundButton>
      </FloatingBar>
      <div className="-mx-4 border-b-[1.5px] border-ink">
        {photos.length ? (
          <Gallery ids={photos} alt={recipe.name} ratio="aspect-square max-h-[56dvh] w-full" />
        ) : (
          <div className="aspect-[5/4] max-h-[44dvh] w-full">
            <NameArt name={recipe.name} recipe={recipe} />
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-6">
        <header>
          <h1 className="text-[25px] leading-tight font-bold">{recipe.name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14px] text-mute">
            <span className="flex items-center gap-1">
              <Icon name={course.icon} size={20} />
              {course.label}
            </span>
            {source.minutes > 0 && (
              <span className="num flex items-center gap-1">
                <Icon name="flash" size={18} />
                {minutesText(source.minutes)}
              </span>
            )}
            {last && (
              <span>
                做过 {cooks.length} 次，上次 {ago(last.at)}
              </span>
            )}
          </div>
          {PEOPLE.some((p) => scoreOf(k, recipe, p) > 0) && (
            <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1">
              {PEOPLE.filter((p) => scoreOf(k, recipe, p) > 0).map((p) => {
                const score = scoreOf(k, recipe, p)
                return (
                  <span key={p} className="flex items-center gap-1.5">
                    <Face id={p} size={30} mood={scoreMood(score)} />
                    <Paws score={score} size={17} />
                  </span>
                )
              })}
            </div>
          )}
          {recipe.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {recipe.tags.map((t) => {
                const icon = iconForTag(t)
                return (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 rounded-full bg-mint-soft px-2.5 py-1 text-[13px] text-mint-deep"
                  >
                    {icon && <Icon name={icon} size={17} />}
                    {t}
                  </span>
                )
              })}
            </div>
          )}
        </header>

        {reminder && (
          <button
            type="button"
            onClick={() => go(`/meals/${reminder.mealId}`)}
            className="card flex items-start gap-3 !bg-butter-soft px-4 py-3 text-left"
          >
            <IconBulb size={22} className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-mute">
                {shortDate(reminder.at)}
                {reminder.chefs.length === 1 && ` ${k.names[reminder.chefs[0]]}`}留的话
              </span>
              <span className="block text-[16px] leading-relaxed whitespace-pre-wrap">{reminder.nextTime}</span>
            </span>
          </button>
        )}

        {recipe.sources.length > 1 && (
          <ChipStrip className="-my-1" label="几种做法">
            {recipe.sources.map((s) => (
              <button
                type="button"
                key={s.id}
                className="chip"
                aria-pressed={s.id === source.id}
                onClick={() => setSourceId(s.id)}
              >
                <PlatformBadge platform={s.platform} size={19} />
                {sourceTab(s, recipe.sources)}
              </button>
            ))}
          </ChipStrip>
        )}
        {(source.url || (recipe.sources.length === 1 && source.label)) && (
          <div className="-mt-2 flex items-center gap-2 text-[14px] text-mute">
            {recipe.sources.length === 1 ? (
              <>
                <PlatformBadge platform={source.platform} />
                <span className="min-w-0 flex-1 truncate">{sourceName(source)}</span>
              </>
            ) : (
              <span className="flex-1" />
            )}
            {source.url && (
              <a href={source.url} target="_blank" rel="noopener noreferrer" className="btn btn-small text-text">
                看原帖
                <IconArrowUpRight size={16} />
              </a>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            className="btn btn-small !min-h-11 hover:!bg-butter-soft"
            onClick={() => setReview({ recipe, source, task: 'check' })}
          >
            <IconReportSearch size={20} />
            菜谱体检
          </button>
          <button
            type="button"
            className="btn btn-small !min-h-11 hover:!bg-butter-soft"
            onClick={() => setReview({ recipe, source, task: 'taste' })}
          >
            <Icon name="heart" size={21} />
            口味分析
          </button>
        </div>

        {source.ingredients.length > 0 && (
          <section>
            <SectionTitle right={<Stepper value={servings} onChange={setServings} unit="人份" label="几个人吃" />}>
              食材
            </SectionTitle>
            <IngredientList
              items={source.ingredients}
              factor={factor}
              done={ready}
              onToggle={(name) => {
                const next = new Set(ready)
                if (!next.delete(name)) next.add(name)
                setReady(next)
              }}
            />
            <button type="button" className="btn btn-butter mt-3 w-full" onClick={() => void shop()}>
              <IconShoppingCartPlus size={21} />
              {ready.size ? '没打勾的加进买菜清单' : '加进买菜清单'}
            </button>
          </section>
        )}

        {source.steps.length > 0 && (
          <section>
            <SectionTitle>做法</SectionTitle>
            <StepList steps={source.steps} place={place} />
          </section>
        )}
        {source.tips && (
          <section className="rounded-[18px] bg-mint-soft px-4 py-3">
            <h2 className="text-[14px] font-semibold text-mint-deep">小贴士</h2>
            <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-wrap">{source.tips}</p>
          </section>
        )}
        {source.screens.length > 0 && (
          <section>
            <SectionTitle>存下的截图</SectionTitle>
            <Strip ids={source.screens} alt="做法截图" size={104} />
          </section>
        )}
        {(blank || (!source.steps.length && !source.ingredients.length && !source.screens.length)) && (
          <div className="flex flex-col items-center gap-3 rounded-[18px] border-[1.5px] border-dashed border-ink px-5 py-6 text-center">
            <Icon name="wok" size={56} />
            <p className="text-[15px] text-mute">做法还没写。贴一段文案，或者自己写几步。</p>
            <button type="button" className="btn btn-butter" onClick={edit}>
              去写做法
            </button>
          </div>
        )}

        <History recipe={recipe} />

        <div className="flex gap-3">
          <button type="button" className="btn flex-1 !px-2" onClick={() => setPlanning(true)}>
            <IconCalendarPlus size={20} />
            排进菜单
          </button>
          {!blank && (
            <button
              type="button"
              className="btn flex-1 !px-2"
              onClick={() => void shareText(asText(recipe, source, factor, servings))}
            >
              <IconCopy size={19} />
              发给别人
            </button>
          )}
        </div>
      </div>

      <div className="dock flex gap-3">
        {source.steps.length > 0 && (
          <button
            type="button"
            className="btn btn-main flex-1"
            onClick={() =>
              go(`/recipes/${recipe.id}/cook?${new URLSearchParams({ source: source.id, servings: String(servings) })}`)
            }
          >
            <Icon name="wok" size={26} />
            开始做
          </button>
        )}
        <button
          type="button"
          className={source.steps.length ? 'btn' : 'btn btn-main flex-1'}
          onClick={() => go(record)}
        >
          <IconToolsKitchen2 size={20} />
          {source.steps.length ? '记一次' : '做好了，记一次'}
        </button>
      </div>
      {planning && <PlanSheet recipe={recipe} onClose={() => setPlanning(false)} />}
      {review && <ReviewSheet {...review} onClose={() => setReview(undefined)} />}
    </article>
  )
}
