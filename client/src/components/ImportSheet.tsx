// 现成的做法贴进来，自动拆成食材和步骤；截图先交给 Cursor 识字
import {
  IconAlertCircle,
  IconChevronDown,
  IconCircleCheck,
  IconClipboardText,
  IconClock,
  IconLoader2,
} from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { parseRecipeText, type ParsedRecipe } from '@shared/recipeText'
import { Icon } from '@/art/Art'
import { api, messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import type { Photo } from '@/lib/db'
import { iconFor } from '@/lib/foods'
import { minutesText } from '@/lib/cooktext'
import { original } from '@/lib/photos'
import { Sheet } from './Sheet'
import { Face, useHome } from './ui'

const worth = (r: ParsedRecipe) => r.ingredients.length + r.steps.length > 0

function Preview({
  parsed,
  dropped,
  onDrop,
}: {
  parsed: ParsedRecipe
  dropped: Set<string>
  onDrop: (key: string) => void
}) {
  const off = (key: string) => (dropped.has(key) ? 'opacity-35 line-through' : '')
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-mute">核对一下，点一下可以去掉不要的。放进菜谱以后还能接着改。</p>
      {(parsed.title || parsed.servings > 0 || parsed.minutes > 0) && (
        <p className="text-[18px] font-semibold">
          {parsed.title}
          <span className="ml-2 text-[13px] font-normal text-mute">
            {[parsed.servings > 0 && `${parsed.servings} 人份`, minutesText(parsed.minutes)]
              .filter(Boolean)
              .join(' · ')}
          </span>
        </p>
      )}
      {parsed.ingredients.length > 0 && (
        <section>
          <h3 className="mb-2 text-[14px] font-semibold">食材 {parsed.ingredients.length} 样</h3>
          <div className="flex flex-wrap gap-1.5">
            {parsed.ingredients.map((item, i) => (
              <button
                type="button"
                key={i}
                onClick={() => onDrop(`i${i}`)}
                className={cx(
                  'press flex items-center gap-1.5 rounded-xl border-[1.5px] border-dash bg-white py-1 pr-2.5 pl-1.5 text-[14px]',
                  off(`i${i}`),
                )}
              >
                <Icon name={iconFor(item.name)} size={24} />
                {item.name}
                {item.amount && <span className="text-mute">{item.amount}</span>}
              </button>
            ))}
          </div>
        </section>
      )}
      {parsed.steps.length > 0 && (
        <section>
          <h3 className="mb-2 text-[14px] font-semibold">步骤 {parsed.steps.length} 步</h3>
          <ol className="card rows overflow-hidden">
            {parsed.steps.map((step, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => onDrop(`s${i}`)}
                  className={cx(
                    'flex w-full gap-3 px-3 py-2.5 text-left text-[15px] whitespace-pre-wrap',
                    off(`s${i}`),
                  )}
                >
                  <span className="num shrink-0 font-semibold text-tomato-deep">{i + 1}</span>
                  {step}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
      {parsed.tips && (
        <section>
          <h3 className="mb-1 text-[14px] font-semibold">小贴士</h3>
          <p className="text-[14px] whitespace-pre-wrap text-mute">{parsed.tips}</p>
        </section>
      )}
      {parsed.intro && (
        <details className="text-[13px] text-mute">
          <summary className="cursor-pointer">还有几句没放进去</summary>
          <p className="mt-1 whitespace-pre-wrap">{parsed.intro}</p>
        </details>
      )}
    </div>
  )
}

export type Imported = Pick<ParsedRecipe, 'title' | 'servings' | 'minutes' | 'ingredients' | 'steps' | 'tips' | 'tags'>

type Scan = { elapsed: number } & (Awaited<ReturnType<typeof api.recognize>> | { error: string })

function ScanTimer() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span role="timer" className="num ml-auto text-mute">
      已用 {seconds} 秒
    </span>
  )
}

function ScanRow({ n, scan, current }: { n: number; scan?: Scan; current: boolean }) {
  const label = <span className="font-semibold">第 {n} 张</span>
  if (!scan) {
    return (
      <div className="flex items-center gap-2.5 px-3 py-3.5">
        {current ? (
          <IconLoader2 size={21} className="animate-spin text-tomato-deep" />
        ) : (
          <IconClock size={21} className="text-mute" />
        )}
        {label}
        <span className="text-mute">{current ? '识别中' : '等待中'}</span>
        {current && <ScanTimer />}
      </div>
    )
  }
  const failed = 'error' in scan
  const info = (
    <span className="flex min-w-0 flex-1 items-center gap-2.5">
      {failed ? (
        <IconAlertCircle size={21} className="shrink-0 text-tomato-deep" />
      ) : (
        <IconCircleCheck size={21} className="shrink-0 text-mint-deep" />
      )}
      <span className="min-w-0">
        <span className="flex flex-wrap items-baseline gap-x-2">
          {label}
          <span className={failed ? 'text-tomato-deep' : 'text-mint-deep'}>{failed ? '识别失败' : '已识别'}</span>
          <span className="num text-[13px] text-mute">
            {scan.elapsed < 1000 ? '不到 1 秒' : `${(scan.elapsed / 1000).toFixed(1)} 秒`}
          </span>
        </span>
        <span className="mt-0.5 block text-[13px] text-mute [overflow-wrap:anywhere]">
          {failed ? scan.error : scan.model === 'auto' ? '自动选择模型' : scan.model}
        </span>
      </span>
    </span>
  )
  if (failed) return <div className="px-3 py-3">{info}</div>
  return (
    <details className="group">
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-3 hover:bg-cream active:bg-butter-soft [&::-webkit-details-marker]:hidden">
        {info}
        <span className="flex shrink-0 items-center gap-1 text-tomato-deep">
          <span className="group-open:hidden">查看原文</span>
          <span className="hidden group-open:inline">收起原文</span>
          <IconChevronDown size={16} className="transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <p className="mx-3 mb-3 rounded-xl bg-cream p-3 text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">
        {scan.text}
      </p>
    </details>
  )
}

export function ImportSheet({
  screens,
  initial = '',
  onClose,
  onDone,
}: {
  screens?: { id: string; photo?: Photo }[]
  initial?: string
  onClose: () => void
  onDone: (result: Imported, text: string) => void
}) {
  const { me } = useHome()
  const [text, setText] = useState(initial)
  const [parsed, setParsed] = useState<ParsedRecipe | null>(() => (initial ? parseRecipeText(initial) : null))
  const [dropped, setDropped] = useState(new Set<string>())
  const [scans, setScans] = useState<Scan[]>([])
  const reading = screens && scans.length < screens.length
  const error = scans.some((scan) => 'error' in scan)
  const box = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!screens) return
    let active = true
    void (async () => {
      const finished: Scan[] = []
      for (const screen of screens) {
        const start = performance.now()
        let result
        try {
          result = await api.recognize(await original(screen.id, screen.photo))
        } catch (e) {
          result = { error: messageOf(e) }
        }
        if (!active) return
        finished.push({ ...result, elapsed: performance.now() - start })
        setScans([...finished])
      }
      const all = finished.flatMap((scan) => ('text' in scan ? [scan.text] : [])).join('\n')
      setText(all)
      if (all) setParsed(parseRecipeText(all, { wrapped: true }))
    })()
    return () => {
      active = false
    }
    // 打开时认一遍，之后改字由人来
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const read = (value: string) => {
    setText(value)
    setDropped(new Set())
    setParsed(value.trim() ? parseRecipeText(value) : null)
  }
  const paste = async () => {
    try {
      const value = await navigator.clipboard.readText()
      if (value) read(value)
      else box.current?.focus()
    } catch {
      // 不给读剪贴板（http 或者没同意）就让人自己长按粘贴
      box.current?.focus()
    }
  }
  const good = parsed && worth(parsed)
  const done = () => {
    if (!parsed) return
    onDone(
      {
        ...parsed,
        ingredients: parsed.ingredients.filter((_, i) => !dropped.has(`i${i}`)),
        steps: parsed.steps.filter((_, i) => !dropped.has(`s${i}`)),
      },
      text,
    )
  }

  return (
    <Sheet
      title={screens ? '截图识字' : '粘贴做法'}
      tall
      onClose={onClose}
      footer={
        <div className="flex gap-3">
          <button type="button" className="btn" onClick={onClose}>
            {screens ? '只留截图' : '算了'}
          </button>
          <button type="button" className="btn btn-main flex-1" disabled={!good} onClick={done}>
            放进菜谱
          </button>
        </div>
      }
    >
      {screens && (
        <>
          {reading && (
            <div role="status" className="flex flex-col items-center gap-3 py-6 text-center text-[15px] text-mute">
              <Face id={me} size={84} hat className="anim-bob" />
              正在看第 {scans.length + 1} 张，共 {screens.length} 张…
            </div>
          )}
          <ol aria-label="截图识别状态" className="card rows mb-4 overflow-hidden text-[14px]">
            {screens.map((screen, i) => (
              <li key={screen.id}>
                <ScanRow n={i + 1} scan={scans[i]} current={i === scans.length} />
              </li>
            ))}
          </ol>
        </>
      )}
      {!reading && (
        <div className="flex flex-col gap-4">
          {error && (
            <p className="rounded-2xl bg-tomato-soft px-4 py-3 text-[14px] text-tomato-deep">
              截图会留在菜谱里，之后编辑时可以再认一次。
            </p>
          )}
          {good ? (
            <Preview
              parsed={parsed}
              dropped={dropped}
              onDrop={(key) =>
                setDropped((old) => {
                  const next = new Set(old)
                  if (!next.delete(key)) next.add(key)
                  return next
                })
              }
            />
          ) : (
            !error && (
              <p className="text-[14px] leading-relaxed text-mute">
                {text.trim()
                  ? '还没认出食材或步骤。写上「食材」「做法」这样的小标题，或者一行写一样，就能认出来。'
                  : '小红书、抖音的文案，下厨房的做法，备忘录里记的，整段贴进来就行。会自动分成食材和步骤。'}
              </p>
            )
          )}
          <details open={!good} className="group">
            <summary className={cx('mb-2 cursor-pointer text-[14px] text-mute', !good && 'hidden')}>
              改原文，重新整理
            </summary>
            <textarea
              ref={box}
              className="field min-h-44 leading-relaxed"
              value={text}
              onChange={(e) => read(e.target.value)}
              placeholder={'番茄炒蛋\n番茄 2 个\n鸡蛋 3 个\n1. 番茄切块，鸡蛋打散\n2. …'}
              aria-label="做法原文"
            />
          </details>
          {!text && !screens && (
            <button type="button" className="btn btn-butter" onClick={paste}>
              <IconClipboardText size={20} />
              粘贴刚才复制的
            </button>
          )}
        </div>
      )}
    </Sheet>
  )
}
