// 存菜谱：贴文案、认截图、点食材库，或者一步一步自己写
import {
  IconAlarm,
  IconArrowDown,
  IconArrowUp,
  IconCamera,
  IconClipboardText,
  IconCornerDownLeft,
  IconLink,
  IconPhotoPlus,
  IconPlus,
  IconScan,
  IconTrash,
  IconUser,
  IconX,
} from '@tabler/icons-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { splitIngredients } from '@shared/amounts'
import type { Course, Ingredient, Recipe, Source, Step } from '@shared/model'
import { splitSteps } from '@shared/recipeText'
import { parseShare, platformFor } from '@shared/sources'
import { Icon } from '@/art/Art'
import { AutoText } from '@/components/AutoText'
import { LeaveSheet, useDraftId } from '@/components/Drafts'
import { AmountSheet, FoodPicker } from '@/components/FoodPicker'
import { type Imported, ImportSheet } from '@/components/ImportSheet'
import { byGroup, PlatformBadge } from '@/components/Method'
import { PhotoEditor } from '@/components/PhotoEditor'
import { Photo, PhotoInput } from '@/components/photos'
import { Confirm, Sheet } from '@/components/Sheet'
import { TagChip, TagPicker } from '@/components/TagPicker'
import { celebrate, showToast } from '@/components/Toast'
import {
  ChipStrip,
  NameArt,
  PageHeader,
  SectionTitle,
  Stepper,
  useBack,
  useFixedOptions,
  useGo,
  useHome,
} from '@/components/ui'
import { messageOf } from '@/lib/api'
import { timersIn } from '@/lib/cooktext'
import { cx } from '@/lib/cx'
import type { Photo as PhotoData } from '@/lib/db'
import { type DraftState, useDraft } from '@/lib/draft'
import { iconFor } from '@/lib/foods'
import { pickFoods } from '@/lib/foodSelection'
import { courseOf, isBlank, newRecipe, newSource, newStep, sourceTab } from '@/lib/kitchen'
import { COURSES, courseInfo, SCENES, STEP_PHRASES, TAG_GROUPS } from '@/lib/presets'
import { save } from '@/lib/sync'

export interface RecipeForm {
  recipe: Recipe
  /** 正在写的是哪种做法 */
  current: string
  /** 只在本机草稿标记，提醒核对，保存时不进入菜谱。 */
  fromAdvice?: true
}

const MINUTES = [10, 15, 20, 30, 45, 60, 90, 120]
const QUICK_TAGS = SCENES.slice(0, 9).map((s) => s.name)
const PRESET_TAGS = new Set(TAG_GROUPS.flatMap((g) => g.tags.map((t) => t.name)))

function MinutesPicker({ value, onPick }: { value: number; onPick: (minutes: number) => void }) {
  const minutes = useFixedOptions(MINUTES, value ? [value] : [])
  return (
    <ChipStrip label="总时长">
      {minutes
        .sort((a, b) => a - b)
        .map((m) => (
          <button type="button" key={m} className="num chip" aria-pressed={value === m} onClick={() => onPick(m)}>
            {m < 60 ? `${m} 分钟` : `${m / 60} 小时`}
          </button>
        ))}
    </ChipStrip>
  )
}

// —— 食材 ——
function IngredientEditor({
  items,
  onChange,
}: {
  items: Ingredient[]
  onChange: (next: (items: Ingredient[]) => Ingredient[]) => void
}) {
  const { k } = useHome()
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<number>()
  const [text, setText] = useState('')
  const add = (list: Pick<Ingredient, 'name' | 'amount'>[]) =>
    onChange((old) => [
      ...old,
      ...list
        .filter((i) => !old.some((o) => o.name === i.name))
        .map((i) => ({ name: i.name, amount: i.amount, group: '' })),
    ])
  const commit = () => {
    const list = text.split('\n').flatMap(splitIngredients)
    if (list.length) add(list)
    setText('')
  }
  const patch = (index: number, change: Partial<Ingredient>) =>
    onChange((old) => old.map((x, i) => (i === index ? { ...x, ...change } : x)))
  const remove = (index: number) => onChange((old) => old.filter((_, i) => i !== index))
  const current = editing === undefined ? undefined : items[editing]
  return (
    <div>
      {byGroup(items).map(([group, list]) => (
        <div key={group} className="mb-3">
          {group && <h4 className="mb-1.5 text-[13px] font-semibold text-mute">{group}</h4>}
          <ul className="card rows overflow-hidden">
            {list.map((item) => {
              const index = items.indexOf(item)
              return (
                <li key={index} className="flex items-center gap-2 pl-2.5">
                  <Icon name={iconFor(item.name, k.foodByName.get(item.name))} size={30} />
                  <input
                    className="bare h-11 flex-1 text-[15px]"
                    value={item.name}
                    aria-label="食材名字"
                    onChange={(e) => patch(index, { name: e.target.value, bundleIds: undefined })}
                    onBlur={() => !item.name.trim() && remove(index)}
                  />
                  <button
                    type="button"
                    aria-label={`${item.name}的用量`}
                    onClick={() => setEditing(index)}
                    className={cx(
                      'num max-w-[45%] shrink-0 truncate rounded-lg px-2.5 py-1 text-[15px]',
                      item.amount ? 'bg-butter-soft font-medium' : 'border border-dashed border-faint text-mute',
                    )}
                  >
                    {item.amount || '用量'}
                  </button>
                  <button
                    type="button"
                    aria-label={`去掉${item.name}`}
                    onClick={() => remove(index)}
                    className="flex h-11 w-9 shrink-0 items-center justify-center text-faint"
                  >
                    <IconX size={17} />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      <div className="flex gap-2">
        <input
          className="field min-w-0 flex-1"
          value={text}
          aria-label="写一样食材"
          placeholder={items.length ? '再写一样' : '鸡蛋 3 个，回车'}
          enterKeyHint="done"
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text')
            if (!pasted.includes('\n')) return
            e.preventDefault()
            add(pasted.split('\n').flatMap(splitIngredients))
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
            e.preventDefault()
            commit()
          }}
        />
        <button type="button" className="btn btn-butter !min-h-0 !px-4 !text-[15px]" onClick={() => setPicking(true)}>
          <Icon name="basket" size={24} />
          食材库
        </button>
      </div>
      {picking && (
        <FoodPicker
          taken={items}
          onPick={(option) => onChange((old) => pickFoods(old, option, (i) => ({ ...i, group: '' })))}
          onClose={() => setPicking(false)}
        />
      )}
      {current && (
        <AmountSheet
          name={current.name}
          amount={current.amount}
          group={current.group}
          groups={[...new Set(items.map((i) => i.group))]}
          onGroup={(group) => patch(editing!, { group })}
          onChange={(amount) => patch(editing!, { amount })}
          onRemove={() => {
            remove(editing!)
            setEditing(undefined)
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </div>
  )
}

// —— 步骤 ——
function StepEditor({
  steps,
  onChange,
  drafts,
}: {
  steps: Step[]
  onChange: (next: (steps: Step[]) => Step[]) => void
  drafts: DraftState<RecipeForm>
}) {
  const focus = useRef<string>(undefined)
  const list = useRef<HTMLOListElement>(null)
  const [breakTarget, setBreakTarget] = useState<HTMLTextAreaElement>()
  const hold = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> }>(undefined)
  const cancelHold = () => {
    clearTimeout(hold.current?.timer)
    hold.current = undefined
  }
  useEffect(() => cancelHold, [])
  useEffect(() => {
    if (!focus.current) return
    const el = list.current?.querySelector<HTMLTextAreaElement>(`[data-step="${focus.current}"]`)
    focus.current = undefined
    el?.focus()
  })
  const patch = (id: string, change: (step: Step) => Step) =>
    onChange((old) => old.map((s) => (s.id === id ? change(s) : s)))
  const lineBreak = (id: string, field: HTMLTextAreaElement) => {
    // 手机上长按可能顺带选中一个词，在选区末尾插入，不吞掉原文。
    const at = field.selectionEnd
    field.focus({ preventScroll: true })
    field.setRangeText('\n', at, at, 'end')
    const text = field.value
    patch(id, (s) => ({ ...s, text }))
    setBreakTarget(undefined)
  }
  const insert = (after: string | null, added: Step[], focusLast = true) => {
    if (focusLast) focus.current = added.at(-1)?.id
    onChange((old) => {
      const at = after ? old.findIndex((s) => s.id === after) + 1 : old.length
      return [...old.slice(0, at), ...added, ...old.slice(at)]
    })
  }
  const swap = (i: number, j: number) =>
    onChange((old) => {
      const next = [...old]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const phrase = (text: string) => {
    const last = steps.at(-1)
    if (last && !last.text.trim()) patch(last.id, (s) => ({ ...s, text }))
    else insert(null, [newStep(text)], false)
  }
  const small = 'press flex h-9 w-9 items-center justify-center rounded-full text-mute disabled:opacity-25'

  return (
    <div>
      <ol ref={list} className="flex flex-col gap-3">
        {steps.map((step, i) => {
          const timers = timersIn(step.text)
          return (
            <li
              key={step.id}
              className="card px-3 pt-3 pb-2"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setBreakTarget(undefined)
              }}
            >
              <div className="flex items-start gap-2.5">
                <span className="num mt-0.5 flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-ink bg-tomato px-1 text-[15px] font-semibold">
                  {i + 1}
                </span>
                <AutoText
                  data-step={step.id}
                  className="bare resize-none py-0.5 text-[16px] leading-[1.7]"
                  value={step.text}
                  aria-label={`第 ${i + 1} 步`}
                  placeholder={i ? '接下来…' : '番茄切块，鸡蛋打散'}
                  enterKeyHint="next"
                  onPointerDown={(e) => {
                    cancelHold()
                    if (!e.isPrimary || e.button !== 0) return
                    const field = e.currentTarget
                    hold.current = {
                      x: e.clientX,
                      y: e.clientY,
                      timer: setTimeout(() => setBreakTarget(field), 450),
                    }
                  }}
                  onPointerMove={(e) => {
                    const start = hold.current
                    if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancelHold()
                  }}
                  onPointerUp={cancelHold}
                  onPointerCancel={cancelHold}
                  onPointerLeave={cancelHold}
                  onChange={(e) => patch(step.id, (s) => ({ ...s, text: e.target.value }))}
                  onPaste={(e) => {
                    const parts = splitSteps(e.clipboardData.getData('text'))
                    if (parts.length < 2) return
                    e.preventDefault()
                    patch(step.id, (s) => ({ ...s, text: `${s.text}${parts[0]}` }))
                    insert(
                      step.id,
                      parts.slice(1).map((t) => newStep(t)),
                    )
                  }}
                  onKeyDown={(e) => {
                    if (e.nativeEvent.isComposing) return
                    const el = e.currentTarget
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      const rest = step.text.slice(el.selectionEnd)
                      if (!step.text.trim() && !rest) return
                      patch(step.id, (s) => ({ ...s, text: step.text.slice(0, el.selectionStart).trimEnd() }))
                      insert(step.id, [newStep(rest.trimStart())])
                    } else if (e.key === 'Backspace' && !step.text && !step.photos.length && steps.length > 1) {
                      e.preventDefault()
                      focus.current = steps[Math.max(0, i - 1)].id
                      onChange((old) => old.filter((s) => s.id !== step.id))
                    }
                  }}
                />
              </div>
              {step.photos.length > 0 && (
                <div className="mt-2 px-1">
                  <PhotoEditor
                    ids={step.photos}
                    label="步骤图"
                    drafts={drafts}
                    onChange={(next) => patch(step.id, (s) => ({ ...s, photos: next(s.photos) }))}
                  />
                </div>
              )}
              <div className="mt-1 flex items-center">
                {!step.photos.length && (
                  <PhotoInput
                    label={`给第 ${i + 1} 步加图`}
                    disabled={drafts.busy}
                    onPick={async (files) => {
                      const added = await drafts.pick(files, { onError: showToast })
                      patch(step.id, (s) => ({ ...s, photos: [...s.photos, ...added.map((p) => p.id)] }))
                    }}
                    className="flex h-9 items-center gap-1 rounded-full px-1.5 text-[13px] text-mute"
                  >
                    <IconCamera size={19} />
                    加图
                  </PhotoInput>
                )}
                {breakTarget?.dataset.step === step.id && (
                  <button
                    type="button"
                    className="flex h-9 shrink-0 items-center gap-1 rounded-xl bg-butter-soft px-2 text-[14px] font-medium"
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={() => lineBreak(step.id, breakTarget)}
                  >
                    <IconCornerDownLeft size={17} />
                    换行
                  </button>
                )}
                {timers.length > 0 && (
                  <span className="ml-1 flex min-w-0 items-center gap-1 truncate text-[12px] text-mute">
                    <IconAlarm size={15} className="shrink-0" />
                    {timers.map((t) => t.text).join('、')} 能计时
                  </span>
                )}
                <span className="flex-1" />
                <button
                  type="button"
                  className={small}
                  aria-label="往上移"
                  disabled={!i}
                  onClick={() => swap(i, i - 1)}
                >
                  <IconArrowUp size={18} />
                </button>
                <button
                  type="button"
                  className={small}
                  aria-label="往下移"
                  disabled={i === steps.length - 1}
                  onClick={() => swap(i, i + 1)}
                >
                  <IconArrowDown size={18} />
                </button>
                <button
                  type="button"
                  className={small}
                  aria-label={`删掉第 ${i + 1} 步`}
                  onClick={() => onChange((old) => old.filter((s) => s.id !== step.id))}
                >
                  <IconTrash size={18} />
                </button>
              </div>
            </li>
          )
        })}
      </ol>
      <div className={cx('flex gap-2', steps.length > 0 && 'mt-3')}>
        <button
          type="button"
          className="btn flex-1 border-dashed !text-[15px]"
          onClick={() => insert(null, [newStep()])}
        >
          <IconPlus size={19} />
          加一步
        </button>
        <PhotoInput
          label="选一组图，一张一步"
          disabled={drafts.busy}
          onPick={async (files) => {
            const added = await drafts.pick(files, { onError: showToast })
            insert(
              null,
              added.map((p) => newStep('', [p.id])),
              false,
            )
          }}
          className="btn flex-1 border-dashed !text-[15px]"
        >
          <IconPhotoPlus size={19} />
          {drafts.busy ? '处理中…' : '一张图一步'}
        </PhotoInput>
      </div>
      <ChipStrip className="mt-3" label="常用的步骤">
        {STEP_PHRASES.map((text) => (
          <button type="button" key={text} className="chip !border-dash text-mute" onClick={() => phrase(text)}>
            {text}
          </button>
        ))}
      </ChipStrip>
    </div>
  )
}

// —— 来源 ——
function SourceLink({
  source,
  onChange,
  onText,
}: {
  source: Source
  onChange: (patch: Partial<Source>) => void
  onText: (text: string) => void
}) {
  const [wanted, setOpen] = useState(false)
  const open = wanted || !!source.url || !!source.label
  const [raw, setRaw] = useState(source.url)
  useEffect(() => setRaw(source.url), [source.url, source.id])
  const receive = (value: string) => {
    setRaw(value)
    if (!value.trim()) return onChange({ url: '', platform: 'home' })
    const share = parseShare(value)
    if (share) {
      onChange({ url: share.url, platform: share.platform, label: source.label || share.author })
      onText(value)
    }
  }
  if (!open)
    return (
      <button
        type="button"
        className="flex items-center gap-1.5 self-start py-1 text-[14px] text-mute"
        onClick={() => setOpen(true)}
      >
        <IconLink size={18} />
        从哪儿学的？贴个链接或写个名字
      </button>
    )
  return (
    <div className="card rows overflow-hidden">
      <label className="flex items-center gap-2.5 px-3">
        <PlatformBadge platform={source.platform} size={24} />
        <input
          className="bare h-12 flex-1"
          value={raw}
          aria-label="原帖链接"
          placeholder="小红书、抖音、YouTube 的链接或整段分享"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => receive(e.target.value)}
        />
        {raw && (
          <button
            type="button"
            aria-label="清掉链接"
            onClick={() => receive('')}
            className="flex h-9 w-8 items-center justify-center text-faint"
          >
            <IconX size={17} />
          </button>
        )}
      </label>
      <label className="flex items-center gap-2.5 px-3">
        <IconUser size={24} stroke={1.7} className="shrink-0 text-mute" />
        <input
          className="bare h-12 flex-1"
          value={source.label}
          maxLength={80}
          aria-label="作者或版本名"
          placeholder={source.platform === 'home' ? '妈妈的做法、少油版…' : '博主名字'}
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </label>
    </div>
  )
}

function CourseSheet({
  value,
  guess,
  onPick,
  onClose,
}: {
  value: Course | ''
  guess: Course
  onPick: (course: Course | '') => void
  onClose: () => void
}) {
  return (
    <Sheet title="算哪一类" onClose={onClose}>
      <div className="grid grid-cols-4 gap-2">
        {COURSES.map((c) => (
          <button
            type="button"
            key={c.key}
            aria-pressed={(value || guess) === c.key}
            onClick={() => {
              onPick(c.key === guess ? '' : c.key)
              onClose()
            }}
            className={cx(
              'press flex flex-col items-center gap-1 rounded-2xl border-[1.5px] pt-3 pb-2 text-[13px]',
              (value || guess) === c.key ? 'border-ink bg-butter' : 'border-dash bg-white',
            )}
          >
            <Icon name={c.icon} size={40} />
            {c.label}
          </button>
        ))}
      </div>
    </Sheet>
  )
}

function ImportButton({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode
  title: string
  hint: string
  children: (body: ReactNode, className: string) => ReactNode
}) {
  return children(
    <>
      {icon}
      <span className="text-[14px] font-semibold">{title}</span>
      <span className="text-[11px] leading-tight text-mute">{hint}</span>
    </>,
    'card press flex min-w-0 flex-1 flex-col items-center gap-1 px-1.5 pt-3 pb-2.5 text-center',
  )
}

/** iPhone 快捷指令把分享文案放在 # 后面带进来，不会发给服务端 */
function readShared(): string {
  return new URLSearchParams(window.location.hash.slice(1)).get('share') ?? ''
}

export default function RecipeEditor({ recipe: saved }: { recipe?: Recipe }) {
  const { k, duo } = useHome()
  const go = useGo()
  const [shared] = useState(() => (saved ? '' : readShared()))
  const { id } = useDraftId(saved?.id)
  const goBack = useBack(saved ? `/recipes/${saved.id}` : '/recipes')
  const draft = useDraft<RecipeForm>(`recipe:${id}`, () => {
    if (saved) return { recipe: saved, current: saved.sources[0].id }
    const recipe = { ...newRecipe(), id }
    const share = parseShare(shared)
    if (share) {
      recipe.name = share.title
      recipe.sources[0] = { ...recipe.sources[0], url: share.url, platform: share.platform, label: share.author }
    }
    return { recipe, current: recipe.sources[0].id }
  })
  const { value: form, change } = draft
  const [saving, setSaving] = useState(false)
  const [sheet, setSheet] = useState<'leave' | 'tags' | 'course' | 'delete' | 'drop-source'>()
  const [importing, setImporting] = useState<{ screens?: { id: string; photo?: PhotoData }[]; text?: string }>()
  const nameBox = useRef<HTMLInputElement>(null)

  // 快捷指令带来的文案里已经有做法的，直接整理好给人看
  useEffect(() => {
    if (shared.split('\n').length > 3) setImporting({ text: shared })
  }, [shared])

  const quickTags = useFixedOptions(QUICK_TAGS, draft.ready ? form.recipe.tags : [])
  if (!draft.ready) return null
  const { recipe } = form
  const source = recipe.sources.find((s) => s.id === form.current) ?? recipe.sources[0]
  const staleAdvice = form.fromAdvice && recipe.updatedAt !== (saved?.updatedAt ?? 0)
  const guess = courseOf({ ...recipe, course: '' })
  const course = courseInfo(recipe.course || guess)
  const starting = !saved && recipe.sources.length === 1 && isBlank({ ...source, url: '' })

  const setRecipe = (patch: Partial<Recipe>) => change((f) => ({ ...f, recipe: { ...f.recipe, ...patch } }))
  const setSource = (patch: (source: Source) => Partial<Source>) =>
    change((f) => ({
      ...f,
      recipe: { ...f.recipe, sources: f.recipe.sources.map((s) => (s.id === source.id ? { ...s, ...patch(s) } : s)) },
    }))
  const nameIt = (title: string) =>
    change((f) => (f.recipe.name.trim() || !title ? f : { ...f, recipe: { ...f.recipe, name: title.slice(0, 80) } }))

  const accept = (result: Imported, text: string) => {
    const share = parseShare(text)
    nameIt(share?.title || result.title)
    setSource((s) => ({
      ...(share && !s.url ? { url: share.url, platform: share.platform, label: s.label || share.author } : {}),
      servings: !s.ingredients.length && result.servings ? result.servings : s.servings,
      minutes: s.minutes || result.minutes,
      ingredients: [
        ...s.ingredients,
        ...result.ingredients.filter((i) => !s.ingredients.some((o) => o.name === i.name && o.amount === i.amount)),
      ],
      steps: [...s.steps.filter((x) => x.text.trim() || x.photos.length), ...result.steps.map((t) => newStep(t))],
      tips: [s.tips, result.tips].filter(Boolean).join('\n'),
    }))
    // 话题里只收认识的标签，「#我的日常」这种不要
    const tags = result.tags.filter((t) => PRESET_TAGS.has(t))
    if (tags.length) change((f) => ({ ...f, recipe: { ...f.recipe, tags: [...new Set([...f.recipe.tags, ...tags])] } }))
    setImporting(undefined)
    showToast('放进去了，核对一下用量')
  }
  const pickScreens = async (files: File[]) => {
    const added = await draft.pick(files, { screen: true, onError: showToast })
    if (!added.length) return
    setSource((s) => ({ screens: [...s.screens, ...added.map((p) => p.id)] }))
    setImporting({ screens: added.map((photo) => ({ id: photo.id, photo })) })
  }

  const submit = async () => {
    if (saving || draft.busy) return
    if (staleAdvice) return showToast('菜谱已更新，请重新分析后再确认')
    if (!recipe.name.trim()) {
      showToast('给这道菜起个名字')
      nameBox.current?.focus()
      return
    }
    const bad = recipe.sources.find((s) => s.url && platformFor(s.url) !== s.platform)
    if (bad) {
      change((f) => ({ ...f, current: bad.id }))
      return showToast('原帖链接不对，改一下或者清掉')
    }
    setSaving(true)
    try {
      const sources = recipe.sources.map((s) => ({
        ...s,
        label: s.label.trim(),
        tips: s.tips.trim(),
        ingredients: s.ingredients
          .map((i) => ({ ...i, name: i.name.trim(), amount: i.amount.trim() }))
          .filter((i) => i.name),
        steps: s.steps.map((x) => ({ ...x, text: x.text.trim() })).filter((x) => x.text || x.photos.length),
      }))
      // 多加了却没写的做法不留
      const filled = sources.filter((s) => !isBlank(s) || s.label)
      await save(
        [{ ...recipe, name: recipe.name.trim(), sources: filled.length ? filled : [sources[0]] }],
        draft.photos,
      )
      await draft.finish()
      if (saved) {
        goBack()
        showToast('改好了')
      } else {
        go(`/recipes/${recipe.id}`, true)
        celebrate(duo.left, duo.right)
      }
    } catch (e) {
      showToast(messageOf(e))
      setSaving(false)
    }
  }
  const remove = async () => {
    if (!saved) return
    try {
      await save([{ ...saved, deleted: 1 }])
      await draft.finish()
      go('/recipes', true)
      showToast(`${saved.name}删掉了`)
    } catch (e) {
      showToast(messageOf(e))
    }
  }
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
      <PageHeader
        title={saved ? '改菜谱' : '存菜谱'}
        back={saved ? `/recipes/${saved.id}` : '/recipes'}
        onBack={() => (draft.touched ? setSheet('leave') : goBack())}
      />
      {draft.restored && (
        <p className="mb-3 flex items-center justify-between gap-2 rounded-2xl bg-butter-soft px-4 py-2 text-[14px]">
          {staleAdvice
            ? '菜谱已更新，请重新分析后再确认'
            : form.fromAdvice
              ? '已带入建议，核对后再点「存好」'
              : '接着上次没写完的'}
          <button
            type="button"
            className="shrink-0 font-semibold"
            onClick={() => void (staleAdvice ? drop() : draft.restart())}
          >
            {staleAdvice ? '放弃草稿' : '重新开始'}
          </button>
        </p>
      )}

      <div className="flex items-center gap-3.5">
        <span className="frame h-26 w-26 shrink-0 !rounded-[20px]">
          {recipe.photos[0] ? (
            <Photo id={recipe.photos[0]} draft={draft.photos.find((p) => p.id === recipe.photos[0])} alt="封面" />
          ) : (
            <NameArt name={recipe.name.trim() || '新菜'} recipe={{ ...recipe, sources: [source] }} />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <input
            ref={nameBox}
            className="w-full border-b-[1.5px] border-ink bg-transparent pb-1 !text-[22px] font-bold outline-none focus:border-tomato-deep"
            value={recipe.name}
            maxLength={80}
            aria-label="菜名"
            placeholder="菜名"
            enterKeyHint="done"
            onChange={(e) => setRecipe({ name: e.target.value })}
            onKeyDown={(e) =>
              e.key === 'Enter' && !e.nativeEvent.isComposing && (e.preventDefault(), e.currentTarget.blur())
            }
          />
          <div className="mt-2.5 flex gap-2">
            <button type="button" className="chip" onClick={() => setSheet('course')}>
              <Icon name={course.icon} size={20} />
              {course.label}
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={recipe.wanted}
              onClick={() => setRecipe({ wanted: !recipe.wanted })}
            >
              <Icon name="heart" size={18} />
              想做
            </button>
          </div>
        </div>
      </div>
      <div className="mt-3">
        <PhotoEditor
          ids={recipe.photos}
          label="菜的照片"
          first="封面"
          drafts={draft}
          onChange={(next) => change((f) => ({ ...f, recipe: { ...f.recipe, photos: next(f.recipe.photos) } }))}
        />
      </div>

      <section className="mt-6 flex flex-col gap-3">
        <SectionTitle
          right={
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                const next = newSource()
                change((f) => ({
                  ...f,
                  current: next.id,
                  recipe: { ...f.recipe, sources: [...f.recipe.sources, next] },
                }))
              }}
            >
              <IconPlus size={16} />
              另一种做法
            </button>
          }
        >
          怎么做
        </SectionTitle>
        {recipe.sources.length > 1 && (
          <ChipStrip className="-mt-1" label="几种做法">
            {recipe.sources.map((s) => (
              <button
                type="button"
                key={s.id}
                className="chip"
                aria-pressed={s.id === source.id}
                onClick={() => change((f) => ({ ...f, current: s.id }))}
              >
                <PlatformBadge platform={s.platform} size={19} />
                {sourceTab(s, recipe.sources)}
              </button>
            ))}
          </ChipStrip>
        )}
        <div className="flex gap-2.5">
          <ImportButton
            icon={<IconClipboardText size={starting ? 32 : 24} stroke={1.6} />}
            title="粘贴做法"
            hint="文案自动拆好"
          >
            {(body, className) => (
              <button
                type="button"
                className={cx(className, starting && '!bg-butter-soft')}
                onClick={() => setImporting({})}
              >
                {body}
              </button>
            )}
          </ImportButton>
          <ImportButton
            icon={
              <IconScan size={starting ? 32 : 24} stroke={1.6} className={draft.busy ? 'animate-pulse' : undefined} />
            }
            title="截图识字"
            hint="发给 Cursor 识别"
          >
            {(body, className) => (
              <PhotoInput
                label="选截图来识字"
                disabled={draft.busy}
                onPick={(files) => void pickScreens(files)}
                className={cx(className, starting && '!bg-mint-soft')}
              >
                {body}
              </PhotoInput>
            )}
          </ImportButton>
        </div>
        <SourceLink
          key={source.id}
          source={source}
          onChange={(patch) => setSource(() => patch)}
          onText={(text) => {
            nameIt(parseShare(text)?.title ?? '')
            if (text.split('\n').length > 3) setImporting({ text })
          }}
        />
      </section>

      <section className="mt-6">
        <SectionTitle
          right={
            <Stepper
              value={source.servings}
              onChange={(servings) => setSource(() => ({ servings }))}
              unit="人份"
              label="几人份"
            />
          }
        >
          食材
        </SectionTitle>
        <IngredientEditor
          items={source.ingredients}
          onChange={(next) => setSource((s) => ({ ingredients: next(s.ingredients) }))}
        />
      </section>

      <section className="mt-6">
        <SectionTitle>步骤</SectionTitle>
        <StepEditor
          steps={source.steps}
          drafts={draft}
          onChange={(next) => setSource((s) => ({ steps: next(s.steps) }))}
        />
      </section>

      <section className="mt-6">
        <SectionTitle>大概多久</SectionTitle>
        <MinutesPicker
          key={source.id}
          value={source.minutes}
          onPick={(m) => setSource((s) => ({ minutes: s.minutes === m ? 0 : m }))}
        />
      </section>

      <section className="mt-6">
        <SectionTitle
          right={
            <button type="button" className="btn btn-small" onClick={() => setSheet('tags')}>
              更多
            </button>
          }
        >
          什么时候吃
        </SectionTitle>
        <div className="flex flex-wrap gap-2">
          {quickTags.map((t) => (
            <TagChip
              key={t}
              name={t}
              on={recipe.tags.includes(t)}
              onClick={() =>
                setRecipe({ tags: recipe.tags.includes(t) ? recipe.tags.filter((x) => x !== t) : [...recipe.tags, t] })
              }
            />
          ))}
        </div>
      </section>

      <section className="mt-6">
        <SectionTitle>小贴士</SectionTitle>
        <textarea
          className="field min-h-20 leading-relaxed"
          value={source.tips}
          aria-label="小贴士"
          placeholder="火候、容易翻车的地方"
          onChange={(e) => setSource(() => ({ tips: e.target.value }))}
        />
      </section>

      {source.screens.length > 0 && (
        <section className="mt-6">
          <SectionTitle
            right={
              <button
                type="button"
                className="btn btn-small"
                onClick={() =>
                  setImporting({
                    screens: source.screens.map((sid) => ({ id: sid, photo: draft.photos.find((p) => p.id === sid) })),
                  })
                }
              >
                <IconScan size={16} />
                再认一次
              </button>
            }
          >
            存下的截图
          </SectionTitle>
          <PhotoEditor
            screen
            ids={source.screens}
            label="截图"
            drafts={draft}
            onChange={(next) => setSource((s) => ({ screens: next(s.screens) }))}
            extra={{
              label: '裁一块当封面',
              onDone: (photo) => {
                change((f) => ({ ...f, recipe: { ...f.recipe, photos: [photo.id, ...f.recipe.photos] } }))
                showToast('封面换好了')
              },
            }}
          />
        </section>
      )}

      <div className="mt-8 flex flex-col items-center gap-1">
        {recipe.sources.length > 1 && (
          <button
            type="button"
            className="px-4 py-2 text-[15px] text-tomato-deep"
            onClick={() => setSheet('drop-source')}
          >
            删掉「{sourceTab(source, recipe.sources)}」这种做法
          </button>
        )}
        {saved && (
          <button
            type="button"
            className="flex items-center gap-1.5 px-4 py-2 text-[15px] text-tomato-deep"
            onClick={() => setSheet('delete')}
          >
            <IconTrash size={18} />
            删掉这道菜
          </button>
        )}
      </div>

      <div className="dock">
        <button type="submit" className="btn btn-main w-full" disabled={saving || draft.busy || staleAdvice}>
          {draft.busy ? '照片处理中…' : saving ? '正在保存…' : '存好'}
        </button>
      </div>

      {importing && (
        <ImportSheet
          screens={importing.screens}
          initial={importing.text}
          onClose={() => setImporting(undefined)}
          onDone={accept}
        />
      )}
      {sheet === 'tags' && (
        <TagPicker tags={recipe.tags} onChange={(tags) => setRecipe({ tags })} onClose={() => setSheet(undefined)} />
      )}
      {sheet === 'course' && (
        <CourseSheet
          value={recipe.course}
          guess={guess}
          onPick={(c) => setRecipe({ course: c })}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'leave' && (
        <LeaveSheet
          onClose={() => setSheet(undefined)}
          onSave={() => (setSheet(undefined), void submit())}
          onKeep={goBack}
          onDrop={() => void drop()}
        />
      )}
      {sheet === 'delete' && saved && (
        <Confirm
          title={`删掉${saved.name}？`}
          body={k.byRecipe.has(saved.id) ? '以前做过的记录和当时的做法会留在餐桌日记里。' : '删了就找不回来了。'}
          action="删掉"
          onConfirm={() => void remove()}
          onClose={() => setSheet(undefined)}
        />
      )}
      {sheet === 'drop-source' && (
        <Confirm
          title="删掉这种做法？"
          body="以前照着它做的记录不受影响。"
          action="删掉"
          onClose={() => setSheet(undefined)}
          onConfirm={() =>
            change((f) => {
              const sources = f.recipe.sources.filter((s) => s.id !== source.id)
              return { ...f, current: sources[0].id, recipe: { ...f.recipe, sources } }
            })
          }
        />
      )}
    </form>
  )
}
