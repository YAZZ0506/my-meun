// 一种做法的样子：食材清单、一步一步的做法。时间可以点开计时，温度标上另一种单位
import { IconAlarm, IconCheck, IconTemperature } from '@tabler/icons-react'
import { useMemo } from 'react'
import { scaleAmount } from '@shared/amounts'
import type { Ingredient, Source, Step } from '@shared/model'
import { PLATFORMS } from '@shared/sources'
import { Icon } from '@/art/Art'
import { readStep } from '@/lib/cooktext'
import { cx } from '@/lib/cx'
import { iconFor } from '@/lib/foods'
import { sourceName } from '@/lib/kitchen'
import { startTimer } from '@/lib/timers'
import { Gallery, Strip } from './photos'
import { showToast } from './Toast'

const COLORS: Record<Source['platform'], string> = {
  home: '#FFD98A',
  red: '#F9B4AC',
  douyin: '#CFE3E6',
  xiachufang: '#F6C9A0',
  bilibili: '#F7C6D6',
  youtube: '#F7B2A6',
  tiktok: '#D6E4E4',
  instagram: '#E8C6DE',
  web: '#DCE6EF',
}
export function PlatformBadge({ platform, size = 20 }: { platform: Source['platform']; size?: number }) {
  const { short } = PLATFORMS[platform]
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md border border-ink font-semibold text-ink"
      style={{
        width: size,
        height: size,
        fontSize: size * (short.length > 1 ? 0.45 : 0.56),
        background: COLORS[platform],
      }}
    >
      {short}
    </span>
  )
}

export function byGroup(items: Ingredient[]): [string, Ingredient[]][] {
  const groups = new Map<string, Ingredient[]>()
  for (const item of items) groups.set(item.group, [...(groups.get(item.group) ?? []), item])
  return [...groups]
}

export function IngredientList({
  items,
  factor = 1,
  done,
  onToggle,
}: {
  items: Ingredient[]
  factor?: number
  done?: Set<string>
  onToggle?: (name: string) => void
}) {
  return (
    <div className="flex flex-col gap-3">
      {byGroup(items).map(([group, list]) => (
        <div key={group}>
          {group && <h4 className="mb-1.5 text-[13px] font-semibold text-mute">{group}</h4>}
          <ul className="card rows overflow-hidden">
            {list.map((item, i) => {
              const ready = done?.has(item.name)
              const row = (
                <>
                  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                    <Icon name={iconFor(item.name)} size={32} className={ready ? 'opacity-35' : undefined} />
                    {ready && <IconCheck size={26} stroke={3} className="absolute text-mint-deep" />}
                  </span>
                  <span className={cx('min-w-0 flex-1 text-[15px]', ready && 'text-mute line-through')}>
                    {item.name}
                  </span>
                  <span className={cx('num max-w-[52%] text-right text-[15px]', ready ? 'text-faint' : 'font-medium')}>
                    {scaleAmount(item.amount, factor)}
                  </span>
                </>
              )
              const box = 'flex w-full items-center gap-2.5 py-1.5 pr-4 pl-3 text-left'
              return (
                <li key={`${item.name}${i}`}>
                  {onToggle ? (
                    <button type="button" aria-pressed={ready} onClick={() => onToggle(item.name)} className={box}>
                      {row}
                    </button>
                  ) : (
                    <div className={box}>{row}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </div>
  )
}

export interface StepPlace {
  /** 哪道菜，计时器上会写 */
  dish: string
  href: string
}

export function StepText({ step, index, place, big }: { step: Step; index: number; place?: StepPlace; big?: boolean }) {
  const pieces = useMemo(() => readStep(step.text), [step.text])
  return (
    <p className={cx('whitespace-pre-wrap', big ? 'text-[22px] leading-[1.75]' : 'text-[16px] leading-[1.8]')}>
      {pieces.map((piece, i) => {
        if (piece.type === 'text') return piece.text
        if (piece.type === 'temp')
          return (
            <span key={i} className="mx-0.5 rounded-lg bg-sky-soft px-1.5 py-0.5 whitespace-nowrap">
              <IconTemperature size="0.95em" className="-mt-0.5 inline" />
              {piece.text}
              <span className="ml-1 text-[0.82em] text-mute">≈ {piece.alt}</span>
            </span>
          )
        if (!place) return piece.text
        return (
          <button
            type="button"
            key={i}
            aria-label={`开始计时 ${piece.text}`}
            onClick={() => {
              startTimer({
                label: place.dish,
                detail: `第 ${index + 1} 步 · ${piece.text}`,
                href: place.href,
                seconds: piece.seconds,
              })
              showToast(`开始计时：${piece.text}`)
            }}
            className="press mx-0.5 inline rounded-lg border-[1.5px] border-ink bg-butter px-1.5 py-0.5 font-medium whitespace-nowrap"
          >
            <IconAlarm size="0.95em" stroke={2.2} className="-mt-0.5 mr-0.5 inline" />
            {piece.text}
          </button>
        )
      })}
    </p>
  )
}

/** 步骤：有图的先看图，编号像贴纸一样压在左上角 */
export function StepList({ steps, place }: { steps: Step[]; place?: StepPlace }) {
  return (
    <ol className="flex flex-col gap-3">
      {steps.map((step, i) => (
        <li key={step.id} className="card relative overflow-hidden">
          {step.photos.length > 0 && (
            <div className="border-b-[1.5px] border-ink">
              <Gallery ids={step.photos} alt={`第 ${i + 1} 步`} />
            </div>
          )}
          <div className={cx('flex gap-3 px-4', step.photos.length && step.text ? 'py-3.5' : 'py-3.5')}>
            <span
              className={cx(
                'num flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-tomato px-1 text-[15px] font-semibold',
                step.photos.length > 0 && 'absolute top-3 left-3 h-8 min-w-8',
              )}
            >
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              {step.text ? (
                <StepText step={step} index={i} place={place} />
              ) : (
                <span className="text-[14px] text-mute">看图</span>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  )
}

/** 记在某一顿里的「当时的做法」 */
export function SourceSummary({ source }: { source: Source }) {
  const blank = !source.ingredients.length && !source.steps.length && !source.screens.length && !source.tips
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-center gap-2 text-[14px] text-mute">
        <PlatformBadge platform={source.platform} />
        {sourceName(source)}
      </p>
      {blank && <p className="text-[14px] text-mute">那天没写具体做法</p>}
      {source.ingredients.length > 0 && <IngredientList items={source.ingredients} />}
      {source.steps.length > 0 && <StepList steps={source.steps} />}
      {source.tips && <p className="text-[14px] leading-relaxed whitespace-pre-wrap text-mute">{source.tips}</p>}
      <Strip ids={source.screens} alt="做法截图" />
    </div>
  )
}
