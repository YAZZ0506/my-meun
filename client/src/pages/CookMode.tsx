// 做菜模式：一屏一步，字大，手上有油也能点；屏幕不会熄
import { IconChevronLeft, IconList, IconX } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { useSearch } from 'wouter'
import { scaleAmount } from '@shared/amounts'
import type { Recipe } from '@shared/model'
import { Icon, Peek } from '@/art/Art'
import { IngredientList, StepText } from '@/components/Method'
import { Gallery } from '@/components/photos'
import { Sheet } from '@/components/Sheet'
import { TimerPills } from '@/components/TimerDock'
import { useBack, useGo, useHome } from '@/components/ui'
import { ingredientsIn } from '@/lib/cooktext'
import { cx } from '@/lib/cx'
import { iconFor } from '@/lib/foods'
import { cooksFor } from '@/lib/kitchen'
import { getPref, setPref } from '@/lib/prefs'
import { useAwake } from '@/lib/screen'

/** 做到第几步，记三个小时：中途接个电话回来还在原来那步 */
interface Progress {
  source: string
  index: number
  at: number
}

export default function CookMode({ recipe }: { recipe: Recipe }) {
  const { k, duo } = useHome()
  const go = useGo()
  const back = useBack(`/recipes/${recipe.id}`)
  const query = new URLSearchParams(useSearch())
  const source = recipe.sources.find((s) => s.id === query.get('source')) ?? recipe.sources[0]
  const factor = (Number(query.get('servings')) || source.servings) / source.servings
  const steps = source.steps
  // 0 是备料，1…n 是步骤，n+1 是做好了
  const [index, setIndex] = useState(() => {
    const saved = getPref<Progress | null>(`cook.${recipe.id}`, null)
    return saved && saved.source === source.id && Date.now() - saved.at < 3 * 3600_000
      ? Math.min(saved.index, steps.length)
      : 0
  })
  const [listing, setListing] = useState(false)
  const [ready, setReady] = useState(new Set<string>())
  const touch = useRef<{ x: number; y: number } | null>(null)
  useAwake()

  const move = (next: number) => {
    const at = Math.max(0, Math.min(steps.length + 1, next))
    setIndex(at)
    setPref(
      `cook.${recipe.id}`,
      at > steps.length ? null : ({ source: source.id, index: at, at: Date.now() } satisfies Progress),
    )
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (listing || (e.key === ' ' && (e.target as HTMLElement).closest('button, a'))) return
      if (e.key === 'ArrowRight' || e.key === ' ') move(index + 1)
      else if (e.key === 'ArrowLeft') move(index - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const step = steps[index - 1]
  const uses = step ? ingredientsIn(step.text, source.ingredients) : []
  const reminder = cooksFor(k, recipe).find((c) => c.nextTime)?.nextTime
  const toggle = (name: string) => {
    const next = new Set(ready)
    if (!next.delete(name)) next.add(name)
    setReady(next)
  }
  const record = `/meals/new?${new URLSearchParams({ dish: recipe.id, source: source.id })}`

  return (
    <div
      className="flex min-h-dvh flex-col pb-[calc(92px+var(--safe-bottom))]"
      onTouchStart={(e) => {
        touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
      }}
      onTouchEnd={(e) => {
        const start = touch.current
        touch.current = null
        // 从屏幕边上划的是系统的返回手势，不当翻页
        if (!start || start.x < 28 || start.x > window.innerWidth - 28 || (e.target as HTMLElement).closest('.strip'))
          return
        const dx = e.changedTouches[0].clientX - start.x
        const dy = e.changedTouches[0].clientY - start.y
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) move(index + (dx < 0 ? 1 : -1))
      }}
    >
      <header className="safe-top sticky top-0 z-20 -mx-4 bg-cream px-4 pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="退出做菜模式"
            onClick={back}
            className="press -ml-2 flex h-10 w-10 items-center justify-center"
          >
            <IconX size={24} />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-center text-[16px] font-semibold">{recipe.name}</h1>
          <button
            type="button"
            aria-label="看食材"
            onClick={() => setListing(true)}
            className="press -mr-2 flex h-10 w-10 items-center justify-center"
          >
            <IconList size={23} />
          </button>
        </div>
        <div
          className="mt-1 flex gap-1"
          role="img"
          aria-label={index === 0 ? '备料' : index > steps.length ? '做好了' : `第 ${index} 步，共 ${steps.length} 步`}
        >
          {Array.from({ length: steps.length + 1 }, (_, i) => (
            <span
              key={i}
              className={cx(
                'h-1.5 flex-1 rounded-full transition-colors',
                i < index ? 'bg-ink' : i === index ? 'bg-tomato' : 'bg-dash',
              )}
            />
          ))}
        </div>
        <TimerPills className="-mx-4 px-4 pt-3" />
      </header>

      {index === 0 ? (
        <main key="prep" className="anim-page flex-1 pt-3">
          <h2 className="text-[24px] font-bold">先备料</h2>
          <p className="mt-0.5 mb-3 text-[14px] text-mute">
            {Math.round(factor * source.servings)} 人份，备好一样点一下
          </p>
          {reminder && (
            <p className="mb-3 rounded-2xl bg-butter px-4 py-3 text-[17px] leading-relaxed whitespace-pre-wrap">
              上次说：{reminder}
            </p>
          )}
          {source.ingredients.length ? (
            <IngredientList items={source.ingredients} factor={factor} done={ready} onToggle={toggle} />
          ) : (
            <p className="py-8 text-center text-[15px] text-mute">这个做法没写食材，直接开始吧</p>
          )}
        </main>
      ) : step ? (
        <main
          key={step.id}
          className={cx('anim-page flex flex-1 flex-col pt-3', !step.photos.length && 'justify-center pb-[12dvh]')}
        >
          {step.photos.length > 0 && (
            <div className="mb-4 overflow-hidden rounded-[20px] border-[1.5px] border-ink">
              <Gallery ids={step.photos} alt={`第 ${index} 步`} />
            </div>
          )}
          <p className="num text-[15px] font-semibold text-tomato-deep">
            第 {index} 步 <span className="font-normal text-mute">/ {steps.length}</span>
          </p>
          <div className="mt-2">
            <StepText
              step={step}
              index={index - 1}
              big
              place={{ dish: recipe.name, href: `/recipes/${recipe.id}/cook?${query}` }}
            />
          </div>
          {uses.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {uses.map((i, n) => (
                <span
                  key={n}
                  className="flex items-center gap-1.5 rounded-xl border-[1.5px] border-dash bg-white py-1 pr-3 pl-1.5 text-[15px]"
                >
                  <Icon name={iconFor(i.name)} size={28} />
                  {i.name}
                  <span className="num text-mute">{scaleAmount(i.amount, factor)}</span>
                </span>
              ))}
            </div>
          )}
          {steps[index] && (
            <p className="mt-7 line-clamp-2 border-t border-dashed border-dash pt-3 text-[14px] leading-relaxed text-mute">
              下一步：{steps[index].text || '看图'}
            </p>
          )}
        </main>
      ) : (
        <main key="done" className="anim-page flex flex-1 flex-col items-center justify-center text-center">
          <div className="w-full max-w-[280px]">
            <Peek duo={duo} mood="yum" width={210} className="anim-hop relative z-10 mx-auto" />
            <div className="gingham flex h-24 items-start justify-center rounded-b-3xl border-[1.5px] border-ink">
              <Icon name="cloche" size={76} className="mt-3" />
            </div>
          </div>
          <h2 className="mt-6 text-[25px] font-bold">{recipe.name}，出锅！</h2>
          <p className="mt-1.5 text-[15px] text-mute">趁热拍一张，吃完再来打分</p>
          <button type="button" className="btn btn-main mt-6 w-full max-w-[280px]" onClick={() => go(record, true)}>
            记下这一顿
          </button>
          <button type="button" className="mt-3 px-4 py-2 text-[15px] text-mute" onClick={back}>
            先不记
          </button>
        </main>
      )}

      {index <= steps.length && (
        <div className="dock flex gap-3">
          {index > 0 && (
            <button type="button" className="btn !min-h-14" aria-label="上一步" onClick={() => move(index - 1)}>
              <IconChevronLeft size={24} />
            </button>
          )}
          <button type="button" className="btn btn-main !min-h-14 flex-1 !text-[18px]" onClick={() => move(index + 1)}>
            {index === 0 ? '开火' : index === steps.length ? '做好了' : '下一步'}
          </button>
        </div>
      )}
      {listing && (
        <Sheet title="食材" onClose={() => setListing(false)}>
          <IngredientList items={source.ingredients} factor={factor} done={ready} onToggle={toggle} />
        </Sheet>
      )}
    </div>
  )
}
