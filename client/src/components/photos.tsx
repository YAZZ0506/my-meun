import { IconCameraPlus, IconChevronLeft, IconChevronRight, IconDownload, IconX } from '@tabler/icons-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '@/art/Art'
import { messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import type { Photo as PhotoData } from '@/lib/db'
import { original, sharePhoto, useOriginal, useThumb } from '@/lib/photos'
import { useOverlay } from './Sheet'
import { showToast } from './Toast'

const draftOf = (drafts: PhotoData[] | undefined, id: string) => drafts?.find((p) => p.id === id)

/** 一张照片，铺满外面的框。照片还没传到时先放一个小相机 */
export function Photo({
  id,
  draft,
  alt = '',
  className,
  contain,
}: {
  id: string
  draft?: PhotoData
  alt?: string
  className?: string
  contain?: boolean
}) {
  const url = useThumb(id, draft)
  const [broken, setBroken] = useState('')
  if (!url || broken === url)
    return (
      <span className={cx('flex h-full w-full items-center justify-center bg-butter-soft', className)}>
        <Icon name="camera" size={34} className="opacity-45" />
        <span className="sr-only">{alt}，照片还没传过来</span>
      </span>
    )
  return (
    <img
      src={url}
      alt={alt}
      decoding="async"
      onError={() => setBroken(url)}
      className={cx('block h-full w-full', contain ? 'object-contain' : 'object-cover', className)}
    />
  )
}

/** 大图位：先放缩略图，原图到了再换上，不会白屏等着 */
function Sharp({
  id,
  draft,
  alt,
  active,
  contain,
}: {
  id: string
  draft?: PhotoData
  alt: string
  active: boolean
  contain?: boolean
}) {
  return (
    <span className="relative block h-full w-full">
      <Photo id={id} draft={draft} alt={alt} contain={contain} />
      {active && <FullLayer id={id} draft={draft} contain={contain} />}
    </span>
  )
}
function FullLayer({ id, draft, contain }: { id: string; draft?: PhotoData; contain?: boolean }) {
  const { url } = useOriginal(id, draft)
  return url ? (
    <img
      src={url}
      alt=""
      decoding="async"
      className={cx('anim-fade absolute inset-0 h-full w-full', contain ? 'object-contain' : 'object-cover')}
    />
  ) : null
}

/** 几张照片拼在一起，中间留一条描边色的缝，像漫画分镜 */
export function Collage({ ids, alt, onOpen }: { ids: string[]; alt: string; onOpen?: (index: number) => void }) {
  const shown = ids.slice(0, 5)
  const layout = [
    '',
    'aspect-[4/3]',
    'aspect-[2/1] grid-cols-2',
    'aspect-[3/2] grid-cols-3 grid-rows-2',
    'aspect-[4/3] grid-cols-2 grid-rows-2',
    'aspect-[6/5] grid-cols-6 grid-rows-[3fr_2fr]',
  ][shown.length]
  const span = (i: number) =>
    shown.length === 3 && i === 0
      ? 'col-span-2 row-span-2'
      : shown.length === 5
        ? i < 2
          ? 'col-span-3'
          : 'col-span-2'
        : ''
  return (
    <div className={cx('grid w-full gap-[1.5px] bg-ink', layout)}>
      {shown.map((id, i) => {
        const body = (
          <>
            <Photo id={id} alt={`${alt} ${i + 1}`} className="absolute inset-0" />
            {i === 4 && ids.length > 5 && (
              <span className="num absolute inset-0 flex items-center justify-center bg-ink/55 text-[20px] font-semibold text-white">
                +{ids.length - 5}
              </span>
            )}
          </>
        )
        const box = cx('relative min-h-0 min-w-0 overflow-hidden', span(i))
        return onOpen ? (
          <button
            type="button"
            key={id}
            onClick={() => onOpen(i)}
            aria-label={`看大图：${alt} ${i + 1}`}
            className={box}
          >
            {body}
          </button>
        ) : (
          <span key={id} className={box}>
            {body}
          </span>
        )
      })}
    </div>
  )
}

/** 左右滑着看的一组照片，跟手吸附 */
function Pager({
  count,
  start = 0,
  onIndex,
  children,
  className,
}: {
  count: number
  start?: number
  onIndex: (i: number) => void
  children: (i: number) => ReactNode
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (box.current) box.current.scrollLeft = start * box.current.clientWidth
  }, [start])
  return (
    <div
      ref={box}
      className={cx('strip h-full w-full snap-x snap-mandatory', className)}
      onScroll={(e) => {
        const el = e.currentTarget
        onIndex(Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))))
      }}
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-full w-full shrink-0 snap-center snap-always">
          {children(i)}
        </div>
      ))}
    </div>
  )
}

/** 详情页顶上的大图 */
export function Gallery({ ids, alt, ratio = 'aspect-[4/3]' }: { ids: string[]; alt: string; ratio?: string }) {
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState<number>()
  return (
    <div className={cx('relative w-full bg-butter-soft', ratio)}>
      <Pager count={ids.length} onIndex={setIndex}>
        {(i) => (
          <button
            type="button"
            aria-label={`看大图：${alt} ${i + 1}`}
            onClick={() => setOpen(i)}
            className="block h-full w-full"
          >
            <Sharp id={ids[i]} alt={`${alt} ${i + 1}`} active={Math.abs(i - index) < 2} />
          </button>
        )}
      </Pager>
      {ids.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {ids.map((id, i) => (
            <span
              key={id}
              className={cx(
                'h-[7px] rounded-full border border-ink transition-all',
                i === index ? 'w-4 bg-butter' : 'w-[7px] bg-white',
              )}
            />
          ))}
        </div>
      )}
      {open !== undefined && <Viewer ids={ids} start={open} onClose={() => setOpen(undefined)} />}
    </div>
  )
}

/** 小图排成一排，点开看大图 */
export function Strip({
  ids,
  alt,
  size = 84,
  drafts,
  contain,
}: {
  ids: string[]
  alt: string
  size?: number
  drafts?: PhotoData[]
  contain?: boolean
}) {
  const [open, setOpen] = useState<number>()
  if (!ids.length) return null
  return (
    <>
      <div className="strip -mx-4 gap-2 px-4">
        {ids.map((id, i) => (
          <button
            type="button"
            key={id}
            onClick={() => setOpen(i)}
            aria-label={`看大图：${alt} ${i + 1}`}
            className="frame press shrink-0"
            style={{ width: size, height: size }}
          >
            <Photo id={id} draft={draftOf(drafts, id)} alt={`${alt} ${i + 1}`} contain={contain} />
          </button>
        ))}
      </div>
      {open !== undefined && <Viewer ids={ids} start={open} drafts={drafts} onClose={() => setOpen(undefined)} />}
    </>
  )
}

/** 双指放大、双击放大、放大后拖着看 */
function Zoomable({ children, onZoom }: { children: ReactNode; onZoom: (on: boolean) => void }) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  const [moving, setMoving] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const points = useRef(new Map<number, { x: number; y: number }>())
  const from = useRef({ scale: 1, x: 0, y: 0, gap: 0, cx: 0, cy: 0 })
  const lastTap = useRef(0)
  const zoomed = view.scale > 1.02

  useEffect(() => onZoom(zoomed), [zoomed, onZoom])

  const measure = () => {
    const [a, b] = [...points.current.values()]
    return b
      ? { gap: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }
      : { gap: 0, cx: a.x, cy: a.y }
  }
  const hold = () => {
    if (points.current.size) from.current = { ...view, ...measure() }
  }
  const clamp = (scale: number, x: number, y: number) => {
    const rect = box.current!.getBoundingClientRect()
    const mx = (rect.width * (scale - 1)) / 2
    const my = (rect.height * (scale - 1)) / 2
    return { scale, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) }
  }
  return (
    <div
      ref={box}
      className="flex h-full w-full items-center justify-center overflow-hidden"
      style={{ touchAction: zoomed ? 'none' : 'pan-x' }}
      onPointerDown={(e) => {
        points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        hold()
        setMoving(true)
        if (points.current.size > 1) return
        const now = Date.now()
        if (now - lastTap.current < 280) {
          const rect = box.current!.getBoundingClientRect()
          setMoving(false)
          setView(
            zoomed
              ? { scale: 1, x: 0, y: 0 }
              : clamp(
                  2.5,
                  (rect.left + rect.width / 2 - e.clientX) * 1.5,
                  (rect.top + rect.height / 2 - e.clientY) * 1.5,
                ),
          )
          lastTap.current = 0
        } else lastTap.current = now
      }}
      onPointerMove={(e) => {
        if (!points.current.has(e.pointerId)) return
        points.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const start = from.current
        const at = measure()
        if (points.current.size > 1 && start.gap) {
          const scale = Math.max(1, Math.min(5, (start.scale * at.gap) / start.gap))
          setView(clamp(scale, start.x + at.cx - start.cx, start.y + at.cy - start.cy))
        } else if (zoomed) setView(clamp(view.scale, start.x + at.cx - start.cx, start.y + at.cy - start.cy))
      }}
      {...Object.fromEntries(
        ['onPointerUp', 'onPointerCancel', 'onPointerLeave'].map((name) => [
          name,
          (e: React.PointerEvent) => {
            points.current.delete(e.pointerId)
            hold()
            if (!points.current.size) setMoving(false)
          },
        ]),
      )}
    >
      <div
        className="h-full w-full"
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          transition: moving ? 'none' : 'transform .2s ease',
        }}
      >
        {children}
      </div>
    </div>
  )
}

export function Viewer({
  ids,
  start = 0,
  drafts,
  onClose,
}: {
  ids: string[]
  start?: number
  drafts?: PhotoData[]
  onClose: () => void
}) {
  useOverlay(onClose)
  const [index, setIndex] = useState(start)
  const [jump, setJump] = useState(start)
  const [zoomed, setZoomed] = useState(false)
  const id = ids[index]
  const save = async () => {
    try {
      await sharePhoto(await original(id, draftOf(drafts, id)))
    } catch (e) {
      showToast(messageOf(e))
    }
  }
  const arrow =
    'absolute top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white disabled:opacity-20 [@media(hover:hover)]:flex'
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="看大图"
      className="anim-fade fixed inset-0 z-50 flex flex-col bg-[#1f1814]"
    >
      <div className="safe-top flex items-center justify-between px-3 pb-2 text-white">
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭"
          className="press flex h-11 w-11 items-center justify-center"
        >
          <IconX size={26} />
        </button>
        <span className="num text-[15px]">{ids.length > 1 && `${index + 1} / ${ids.length}`}</span>
        <button
          type="button"
          onClick={save}
          aria-label="存到相册"
          className="press flex h-11 w-11 items-center justify-center"
        >
          <IconDownload size={23} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1">
        <Pager count={ids.length} start={jump} onIndex={setIndex} className={zoomed ? '!overflow-hidden' : undefined}>
          {(i) => (
            <Zoomable key={ids[i]} onZoom={setZoomed}>
              <Sharp
                id={ids[i]}
                draft={draftOf(drafts, ids[i])}
                alt={`照片 ${i + 1}`}
                active={Math.abs(i - index) < 2}
                contain
              />
            </Zoomable>
          )}
        </Pager>
        {ids.length > 1 && (
          <>
            <button
              type="button"
              aria-label="上一张"
              disabled={!index}
              onClick={() => setJump(index - 1)}
              className={cx(arrow, 'left-3')}
            >
              <IconChevronLeft />
            </button>
            <button
              type="button"
              aria-label="下一张"
              disabled={index === ids.length - 1}
              onClick={() => setJump(index + 1)}
              className={cx(arrow, 'right-3')}
            >
              <IconChevronRight />
            </button>
          </>
        )}
      </div>
      <Unsynced id={id} draft={draftOf(drafts, id)} />
    </div>,
    document.body,
  )
}
/** 原图还拿不到时说一声，免得以为照片糊了 */
function Unsynced({ id, draft }: { id: string; draft?: PhotoData }) {
  const { error } = useOriginal(id, draft)
  return (
    <p className="min-h-12 px-6 pt-2 pb-[max(14px,env(safe-area-inset-bottom))] text-center text-[13px] text-white/75">
      {error && '现在看的是小图，回家连上 Wi-Fi 就能看原图'}
    </p>
  )
}

/** 选照片的按钮：外观由 children 决定 */
export function PhotoInput({
  onPick,
  multiple = true,
  children,
  className,
  label,
  disabled,
}: {
  onPick: (files: File[]) => void
  multiple?: boolean
  children: ReactNode
  className?: string
  label: string
  disabled?: boolean
}) {
  return (
    <label
      className={cx(
        'relative cursor-pointer overflow-hidden focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-tomato-deep',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      {children}
      <input
        type="file"
        accept="image/*"
        aria-label={label}
        multiple={multiple}
        disabled={disabled}
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length) onPick(files)
        }}
      />
    </label>
  )
}

export function AddTile({
  label,
  busy,
  ...input
}: {
  label: string
  busy?: boolean
  onPick: (files: File[]) => void
  multiple?: boolean
}) {
  return (
    <PhotoInput
      {...input}
      label={label}
      disabled={busy}
      className="flex h-21 w-21 shrink-0 flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] border-dashed border-ink/60 bg-white text-[12px] text-mute"
    >
      <IconCameraPlus size={24} stroke={1.7} className={busy ? 'animate-pulse' : undefined} />
      {busy ? '处理中…' : label}
    </PhotoInput>
  )
}
