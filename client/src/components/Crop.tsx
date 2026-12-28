// 裁照片：从小红书截图里把菜单独裁出来当封面
import { IconRotateClockwise2 } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import type { Photo } from '@/lib/db'
import { type Area, cropPhoto, openImage, original } from '@/lib/photos'
import { Sheet } from './Sheet'
import { showToast } from './Toast'

/** 选框用占整张图的比例表示，和屏幕大小无关 */
interface Box {
  x: number
  y: number
  w: number
  h: number
}
const RATIOS = [
  { label: '随意', value: 0 },
  { label: '方形', value: 1 },
  { label: '4 : 3', value: 4 / 3 },
  { label: '3 : 4', value: 3 / 4 },
]
const MIN = 0.08

/** 转 turns 个 90° 以后的选框，换回原图上的位置 */
function toArea(box: Box, turns: number, width: number, height: number): Area {
  const { x, y, w, h } = box
  const [ox, oy, ow, oh] = [
    [x, y, w, h],
    [y, 1 - x - w, h, w],
    [1 - x - w, 1 - y - h, w, h],
    [1 - y - h, x, h, w],
  ][turns]
  return { x: ox * width, y: oy * height, width: ow * width, height: oh * height }
}

function centered(ratio: number, shape: number): Box {
  if (!ratio) return { x: 0.04, y: 0.04, w: 0.92, h: 0.92 }
  // shape 是图的宽高比；选框的宽高比要在像素上等于 ratio
  const w = Math.min(0.92, (0.92 * ratio) / shape)
  const h = (w * shape) / ratio
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
}

export function CropSheet({
  id,
  draft,
  onClose,
  onDone,
}: {
  id: string
  draft?: Photo
  onClose: () => void
  onDone: (photo: Photo) => void
}) {
  const [image, setImage] = useState<HTMLImageElement>()
  const [turns, setTurns] = useState(0)
  const [ratio, setRatio] = useState(0)
  const [box, setBox] = useState<Box>(centered(0, 1))
  const [busy, setBusy] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ part: string; x: number; y: number; box: Box } | null>(null)

  useEffect(() => {
    let active = true
    original(id, draft)
      .then((blob) => openImage(blob))
      .then((img) => active && setImage(img))
      .catch((e) => {
        if (!active) return
        showToast(messageOf(e))
        onClose()
      })
    return () => {
      active = false
    }
    // 只在打开时读一次图
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const size =
    image &&
    (turns % 2 ? { w: image.naturalHeight, h: image.naturalWidth } : { w: image.naturalWidth, h: image.naturalHeight })
  const shape = size ? size.w / size.h : 1

  const down = (part: string) => (e: React.PointerEvent) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { part, x: e.clientX, y: e.clientY, box }
  }
  const move = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d || !frame.current) return
    const rect = frame.current.getBoundingClientRect()
    const dx = (e.clientX - d.x) / rect.width
    const dy = (e.clientY - d.y) / rect.height
    const b = d.box
    if (d.part === 'move') {
      setBox({ ...b, x: Math.max(0, Math.min(1 - b.w, b.x + dx)), y: Math.max(0, Math.min(1 - b.h, b.y + dy)) })
      return
    }
    const left = d.part.includes('l')
    const top = d.part.includes('t')
    // 对角固定，拖动的这个角跟着手走
    const fx = left ? b.x + b.w : b.x
    const fy = top ? b.y + b.h : b.y
    const roomW = left ? fx : 1 - fx
    const roomH = top ? fy : 1 - fy
    let w = Math.max(MIN, Math.min(roomW, b.w + (left ? -dx : dx)))
    let h = Math.max(MIN, Math.min(roomH, b.h + (top ? -dy : dy)))
    if (ratio) {
      h = (w * shape) / ratio
      if (h > roomH) {
        h = roomH
        w = (h * ratio) / shape
      }
    }
    setBox({ x: left ? fx - w : fx, y: top ? fy - h : fy, w, h })
  }
  const up = () => {
    drag.current = null
  }

  const place = { left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }
  const save = async () => {
    if (!image) return
    setBusy(true)
    try {
      onDone(await cropPhoto(image, toArea(box, turns, image.naturalWidth, image.naturalHeight), turns))
    } catch (e) {
      showToast(messageOf(e))
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="裁一下"
      tall
      onClose={onClose}
      footer={
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="btn"
            aria-label="转 90 度"
            onClick={() => {
              setTurns((turns + 1) % 4)
              setBox(centered(ratio, 1 / shape))
            }}
          >
            <IconRotateClockwise2 size={21} />
          </button>
          <button type="button" className="btn btn-main flex-1" disabled={!image || busy} onClick={save}>
            {busy ? '正在裁…' : '就要这块'}
          </button>
        </div>
      }
    >
      <div className="flex h-full flex-col gap-3">
        <div className="flex justify-center gap-2">
          {RATIOS.map((r) => (
            <button
              type="button"
              key={r.label}
              className="chip"
              aria-pressed={ratio === r.value}
              onClick={() => {
                setRatio(r.value)
                setBox(centered(r.value, shape))
              }}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center [container-type:size]">
          {image && size && (
            <div
              ref={frame}
              className="relative touch-none select-none"
              style={{ width: `min(100cqw, ${100 * shape}cqh)`, aspectRatio: `${shape}` }}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
            >
              <div className="absolute inset-0 overflow-hidden">
                <img
                  src={image.src}
                  alt="要裁的照片"
                  draggable={false}
                  className="absolute top-1/2 left-1/2 max-w-none"
                  style={{
                    width: turns % 2 ? `${100 / shape}%` : '100%',
                    transform: `translate(-50%, -50%) rotate(${turns * 90}deg)`,
                  }}
                />
                {/* 选框外面压暗；放在会裁切的这一层里，不会盖到图外面的按钮 */}
                <div className="absolute" style={{ ...place, boxShadow: '0 0 0 9999px rgb(31 24 20 / .55)' }} />
              </div>
              <div className="absolute cursor-move border-2 border-white" style={place} onPointerDown={down('move')}>
                {['tl', 'tr', 'bl', 'br'].map((c) => (
                  <span
                    key={c}
                    onPointerDown={down(c)}
                    className={cx(
                      'absolute flex h-11 w-11 items-center justify-center',
                      c.includes('t') ? '-top-5.5' : '-bottom-5.5',
                      c.includes('l') ? '-left-5.5' : '-right-5.5',
                    )}
                  >
                    <span className="h-4.5 w-4.5 rounded-full border-2 border-ink bg-butter" />
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  )
}
