import {
  IconCameraPlus,
  IconChevronLeft,
  IconChevronRight,
  IconPhoto,
  IconPhotoScan,
  IconScan,
  IconX,
} from '@tabler/icons-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { MAX_PHOTO_BYTES, MAX_THUMB_BYTES } from '../../shared/model'
import { api, messageOf } from './api'
import { db, type Photo } from './db'
import { newId } from './kitchen'
import { Modal, notify } from './ui'

function render(image: HTMLImageElement, edge: number, quality: number) {
  const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('手机暂时无法处理图片')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        canvas.width = canvas.height = 1
        if (blob) resolve(blob)
        else reject(new Error('照片压缩失败，请换张照片试试'))
      },
      'image/jpeg',
      quality,
    ),
  )
}

async function compress(file: File, screen: boolean): Promise<Photo> {
  const image = new Image()
  image.src = URL.createObjectURL(file)
  try {
    await image.decode().catch(() => {
      throw new Error(`无法打开图片「${file.name}」`)
    })
    const full = await render(image, screen ? 4096 : 2048, screen ? 0.94 : 0.86)
    const thumb = await render(image, 640, 0.8)
    if (full.size > MAX_PHOTO_BYTES || thumb.size > MAX_THUMB_BYTES)
      throw new Error('压缩后照片仍超过 12 MB 或缩略图超过 1 MB，请缩小图片')
    return { id: newId(), full, thumb, state: 'upload' }
  } finally {
    URL.revokeObjectURL(image.src)
  }
}

export function useDraftPhotos() {
  const [images, setImages] = useState<Photo[]>([])
  const [busy, setBusy] = useState(false)
  async function pick(files: File[], screen: boolean) {
    setBusy(true)
    try {
      const added: Photo[] = []
      for (const file of files) added.push(await compress(file, screen))
      setImages((old) => [...old, ...added])
      return added
    } finally {
      setBusy(false)
    }
  }
  return { images, busy, pick }
}
export type DraftPhotos = ReturnType<typeof useDraftPhotos>

export async function original(id: string, draft?: Photo) {
  const stored = draft ?? (await db.photos.get(id))
  if (stored?.full) return stored.full
  const full = await api.photo(id, false)
  if (!full) throw new Error('原设备还没传完这张照片，请稍后再试')
  await db.photos.update(id, { full })
  return full
}

function useUrl(blob?: Blob) {
  const [url, set] = useState('')
  useEffect(() => {
    if (!blob) return
    const src = URL.createObjectURL(blob)
    set(src)
    return () => URL.revokeObjectURL(src)
  }, [blob])
  return blob && url ? url : undefined
}

export function PhotoImage({
  id,
  alt,
  draft,
  large = false,
}: {
  id: string
  alt: string
  draft?: Photo
  large?: boolean
}) {
  const photo = useLiveQuery(() => draft ?? db.photos.get(id), [id, draft])
  const [error, setError] = useState('')
  useEffect(() => {
    if (!large || !photo || photo.full) return
    let active = true
    original(id, photo).catch((e) => {
      if (active) setError(messageOf(e))
    })
    return () => {
      active = false
    }
  }, [large, id, photo])
  const url = useUrl(large ? (photo?.full ?? photo?.thumb) : photo?.thumb)
  return (
    <>
      {url ? (
        <img loading="lazy" src={url} alt={alt} />
      ) : (
        <span className="image-pending">
          <IconPhoto size={22} />
          等待照片同步
        </span>
      )}
      {large && !photo?.full && <span className="image-info">{error || '正在加载大图…'}</span>}
    </>
  )
}

function Viewer({
  ids,
  start,
  drafts,
  close,
}: {
  ids: string[]
  start: number
  drafts?: DraftPhotos
  close: () => void
}) {
  const [i, set] = useState(start)
  const id = ids[i]
  return (
    <Modal title={`${i + 1} / ${ids.length}`} close={close} className="viewer">
      <div className="viewer-image">
        <PhotoImage key={id} id={id} alt="照片大图" draft={drafts?.images.find((p) => p.id === id)} large />
      </div>
      {ids.length > 1 && (
        <div className="viewer-nav">
          <button type="button" disabled={!i} aria-label="上一张" className="icon-btn" onClick={() => set(i - 1)}>
            <IconChevronLeft />
          </button>
          <button
            type="button"
            disabled={i === ids.length - 1}
            aria-label="下一张"
            className="icon-btn"
            onClick={() => set(i + 1)}
          >
            <IconChevronRight />
          </button>
        </div>
      )}
    </Modal>
  )
}

interface AlbumProps {
  ids: string[]
  hero?: boolean
  label?: string
  drafts?: DraftPhotos
  onRemove?: (id: string) => void
  onOcr?: (id: string) => void
}

export function Album({ ids, label = '查看照片', hero = false, drafts, onRemove, onOcr }: AlbumProps) {
  const [selected, set] = useState<number>()
  if (!ids.length) return null
  return (
    <>
      <div className={`album ${hero ? 'album-hero' : ''}`}>
        {ids.map((id, i) => (
          <div key={id} className="album-cell">
            <button type="button" onClick={() => set(i)} className="image-frame" aria-label={`${label} ${i + 1}`}>
              <PhotoImage id={id} alt={`${label} ${i + 1}`} draft={drafts?.images.find((p) => p.id === id)} />
            </button>
            {onRemove && (
              <button
                type="button"
                className="remove-image"
                aria-label={`移除照片 ${i + 1}`}
                onClick={() => onRemove(id)}
              >
                <IconX size={14} />
              </button>
            )}
            {onOcr && (
              <button type="button" className="ocr-again" onClick={() => onOcr(id)}>
                <IconScan size={15} />
                识字
              </button>
            )}
          </div>
        ))}
      </div>
      {selected !== undefined && <Viewer start={selected} ids={ids} drafts={drafts} close={() => set(undefined)} />}
    </>
  )
}

interface PickerProps {
  ids: string[]
  drafts: DraftPhotos
  label: string
  onChange: (ids: string[]) => void
  recognize?: (id: string, draft?: Photo) => void
}

export function PhotoPicker({ ids, drafts, label, onChange, recognize }: PickerProps) {
  async function pick(files: File[]) {
    if (!files.length) return
    try {
      const added = await drafts.pick(files, !!recognize)
      onChange([...ids, ...added.map((p) => p.id)])
      if (recognize) recognize(added[0].id, added[0])
    } catch (e) {
      notify(messageOf(e))
    }
  }
  return (
    <div className="picker">
      <Album
        ids={ids}
        drafts={drafts}
        onRemove={(id) => onChange(ids.filter((x) => x !== id))}
        onOcr={
          recognize &&
          ((id) =>
            recognize(
              id,
              drafts.images.find((p) => p.id === id),
            ))
        }
      />
      <label className={`add-image ${recognize ? 'scan' : ''}`}>
        {recognize ? <IconPhotoScan size={21} /> : <IconCameraPlus size={21} />}
        {drafts.busy ? '处理图片中…' : label}
        <input
          type="file"
          aria-label={label}
          accept="image/*"
          multiple={!recognize}
          disabled={drafts.busy}
          onChange={(e) => {
            void pick(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </label>
    </div>
  )
}
