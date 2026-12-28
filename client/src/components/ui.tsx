import { IconChevronLeft, IconMinus, IconPawFilled, IconPlus, IconSearch, IconX } from '@tabler/icons-react'
import { createContext, type ReactNode, useContext, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'wouter'
import type { Person, Recipe } from '@shared/model'
import { DishArt, Mascot, Scene } from '@/art/Art'
import { AVATARS, type Mood } from '@/art/mascot'
import type { Duo } from '@/art/scenes'
import { dishIcons } from '@/lib/foods'
import { courseOf, coverOf, type Kitchen, mainIngredients } from '@/lib/kitchen'
import { cx } from '@/lib/cx'
import { guessCourse } from '@/lib/presets'
import { Photo } from './photos'

// —— 厨房数据 ——
export interface Home {
  k: Kitchen
  me: Person
  /** 今天，YYYY-MM-DD */
  day: string
  duo: Duo
}
export const HomeContext = createContext<Home | null>(null)
export const useHome = () => useContext(HomeContext)!

// —— 跳转 ——
/** 应用内跳转时在 history.state 里做个记号，返回时才知道能不能 back */
export function useGo() {
  const [, navigate] = useLocation()
  return (to: string, replace = false) => navigate(to, { replace, state: { mw: 1 } })
}
/** 返回上一页；直接打开的页面没有历史，回到 fallback */
export function useBack(fallback = '/') {
  const [, navigate] = useLocation()
  return () => {
    if (window.history.state?.mw) window.history.back()
    else navigate(fallback, { replace: true })
  }
}

export function PageHeader({
  title,
  back,
  right,
  onBack,
}: {
  title?: ReactNode
  back: string
  right?: ReactNode
  onBack?: () => void
}) {
  const goBack = useBack(back)
  return (
    <header className="safe-top sticky top-0 z-20 -mx-4 flex items-center gap-2 bg-cream px-4 pb-2">
      <button
        type="button"
        onClick={onBack ?? goBack}
        className="press -ml-2 flex h-10 w-10 shrink-0 items-center justify-center"
        aria-label="返回"
      >
        <IconChevronLeft size={25} stroke={2.1} />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold">{title}</h1>
      <div className="flex min-w-8 shrink-0 items-center justify-end gap-1">{right}</div>
    </header>
  )
}

export function IconButton({
  label,
  onClick,
  children,
  className,
  pressed,
  disabled,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  className?: string
  pressed?: boolean
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'press flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-30',
        className,
      )}
    >
      {children}
    </button>
  )
}

// —— 选择 ——
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  label,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  className?: string
  label: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cx('flex rounded-2xl border-[1.5px] border-ink bg-white p-[3px] text-[14px]', className)}
    >
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-[11px] px-3 font-medium transition-colors',
            o.value === value ? 'bg-ink text-cream' : 'text-mute',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** 预设位置不动。额外选项（如从「更多」贴来的标签）追加到末尾，取消后仍能原地选回。 */
export function useFixedOptions<T extends string | number>(presets: readonly T[], selected: readonly T[]) {
  const [extra, setExtra] = useState<T[]>([])
  const options = new Set([...presets, ...extra])
  const added = selected.filter((value) => !options.has(value))
  if (added.length) setExtra([...extra, ...added])
  return [...options]
}

/** 一排可以左右滑的小标签。打开时先滑到选中的那个，不会藏在屏幕外面 */
export function ChipStrip({ children, className, label }: { children: ReactNode; className?: string; label?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const strip = box.current
    const on = strip?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!strip || !on) return
    const left = on.offsetLeft - strip.scrollLeft
    if (left < 0 || left + on.offsetWidth > strip.clientWidth) {
      strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2
    }
  }, [])
  return (
    <div ref={box} role="group" aria-label={label} className={cx('strip relative -mx-4 gap-2 px-4 py-0.5', className)}>
      {children}
    </div>
  )
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 20,
  unit,
  label,
}: {
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  unit: string
  label: string
}) {
  const button = 'flex h-9 w-9 items-center justify-center disabled:opacity-30'
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex shrink-0 items-center rounded-full border-[1.5px] border-ink bg-white"
    >
      <button
        type="button"
        aria-label={`${label}减一`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className={button}
      >
        <IconMinus size={17} stroke={2.4} />
      </button>
      <span className="num min-w-13 text-center text-[14px] font-semibold" aria-live="polite">
        {value} {unit}
      </span>
      <button
        type="button"
        aria-label={`${label}加一`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className={button}
      >
        <IconPlus size={17} stroke={2.4} />
      </button>
    </div>
  )
}

export function SearchField({
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  value: string
  onChange: (s: string) => void
  placeholder: string
  autoFocus?: boolean
}) {
  return (
    <div className="flex items-center gap-2 rounded-2xl border-[1.5px] border-ink bg-white px-3">
      <IconSearch size={19} className="shrink-0 text-mute" />
      <input
        type="search"
        aria-label={placeholder}
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        enterKeyHint="search"
        className="bare h-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="清空"
          onClick={() => onChange('')}
          className="-mr-1 flex h-9 w-9 shrink-0 items-center justify-center text-mute"
        >
          <IconX size={18} />
        </button>
      )}
    </div>
  )
}

// —— 两个人 ——
export function Face({
  id,
  size = 26,
  hat,
  mood,
  className,
}: {
  id: Person
  size?: number
  hat?: boolean
  mood?: Mood
  className?: string
}) {
  const { k } = useHome()
  return <Mascot avatar={k.avatars[id]} size={size} hat={hat} mood={mood} className={className} title={k.names[id]} />
}
/** 两个头像叠在一起 */
export function Faces({ ids, size = 24, hat }: { ids: Person[]; size?: number; hat?: boolean }) {
  return (
    <span className="flex shrink-0 items-end">
      {ids.map((id, i) => (
        <Face key={id} id={id} size={size} hat={hat} className={i ? '-ml-1.5' : undefined} />
      ))}
    </span>
  )
}
export function usePersonColors(id: Person) {
  const { k } = useHome()
  return AVATARS[k.avatars[id]]
}

// —— 爪印评分 ——
export const SCORE_WORDS = ['还没评', '不太行', '一般般', '好吃', '很好吃', '绝了']
export const scoreMood = (score: number): Mood =>
  (['happy', 'sad', 'meh', 'happy', 'yum', 'love'] as const)[Math.round(score)]

export function Paws({
  score,
  size = 15,
  color = '#F28B70',
  className,
}: {
  score: number
  size?: number
  color?: string
  className?: string
}) {
  return (
    <span
      role="img"
      aria-label={`${Number(score.toFixed(1))} 分，满分 5`}
      className={cx('inline-flex shrink-0', className)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <IconPawFilled key={n} size={size} style={{ color: score >= n - 0.25 ? color : '#E6D9CC' }} />
      ))}
    </span>
  )
}
export function PawsInput({
  score,
  onChange,
  label,
  size = 27,
}: {
  score: number
  onChange: (v: number) => void
  label: string
  size?: number
}) {
  return (
    <span role="group" aria-label={label} className="inline-flex">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          type="button"
          key={n}
          aria-label={`${n} 分：${SCORE_WORDS[n]}`}
          aria-pressed={score === n}
          onClick={() => onChange(score === n ? 0 : n)}
          className="press px-1 py-1.5"
        >
          <IconPawFilled size={size} style={{ color: score >= n ? '#F28B70' : '#E6D9CC' }} />
        </button>
      ))}
    </span>
  )
}

// —— 菜的样子 ——
/** 一道菜的封面：有照片用照片，没有就按菜名画一张 */
export function DishCover({ recipe, className }: { recipe: Recipe; className?: string }) {
  const { k } = useHome()
  const photo = coverOf(k, recipe)
  if (photo) return <Photo id={photo} alt={recipe.name} className={className} />
  return <NameArt name={recipe.name} recipe={recipe} className={className} />
}
export function NameArt({ name, recipe, className }: { name: string; recipe?: Recipe; className?: string }) {
  const ingredients = recipe ? mainIngredients(recipe) : []
  return (
    <DishArt
      name={name}
      icons={dishIcons(name, ingredients)}
      course={recipe ? courseOf(recipe) : guessCourse(name)}
      className={className}
    />
  )
}

export function Empty({
  scene,
  title,
  children,
}: {
  scene: Parameters<typeof Scene>[0]['name']
  title: string
  children?: ReactNode
}) {
  const { duo } = useHome()
  return (
    <div className="flex flex-col items-center px-4 pt-6 pb-8 text-center">
      <Scene name={scene} duo={duo} className="w-full max-w-[290px]" />
      <h2 className="mt-5 text-[18px] font-semibold">{title}</h2>
      {children && (
        <div className="mt-1.5 flex w-full flex-col items-center gap-4 text-[14px] leading-relaxed text-balance text-mute">
          {children}
        </div>
      )}
    </div>
  )
}

export function Missing({ back }: { back: string }) {
  const { me } = useHome()
  const go = useGo()
  return (
    <div className="flex flex-col items-center px-6 pt-28 text-center">
      <Face id={me} size={84} mood="wow" className="anim-bob" />
      <p className="mt-4 text-[15px] text-balance text-mute">这条找不到了，可能还在同步，或者已经删掉了</p>
      <button type="button" className="btn mt-5" onClick={() => go(back, true)}>
        回去看看
      </button>
    </div>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2 flex min-h-8 items-center justify-between gap-3">
      <h2 className="text-[17px] font-semibold">{children}</h2>
      {right}
    </div>
  )
}
