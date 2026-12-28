// 编辑页里的一排照片：加、裁、设为封面、移除
import { IconArrowBarToLeft, IconCrop, IconEye, IconPhotoStar, IconTrash } from '@tabler/icons-react'
import { type ReactNode, useState } from 'react'
import type { Photo as PhotoData } from '@/lib/db'
import type { DraftState } from '@/lib/draft'
import { CropSheet } from './Crop'
import { AddTile, Photo, Viewer } from './photos'
import { Sheet } from './Sheet'
import { showToast } from './Toast'

type Drafts = Pick<DraftState<unknown>, 'photos' | 'busy' | 'pick' | 'addPhotos'>

export function MenuRow({
  icon,
  children,
  onClick,
  danger,
}: {
  icon: ReactNode
  children: ReactNode
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 px-4 py-3.5 text-left text-[16px] ${danger ? 'text-tomato-deep' : ''}`}
    >
      {icon}
      {children}
    </button>
  )
}

export function PhotoEditor({
  ids,
  onChange,
  drafts,
  label,
  first,
  screen,
  extra,
}: {
  ids: string[]
  onChange: (next: (ids: string[]) => string[]) => void
  drafts: Drafts
  label: string
  /** 第一张有特别含义时的叫法，比如「封面」 */
  first?: string
  screen?: boolean
  /** 菜单里多一项，比如「裁一块当封面」：裁好的新照片交给 onDone，原图不动 */
  extra?: { label: string; onDone: (photo: PhotoData) => void }
}) {
  const [menu, setMenu] = useState<string>()
  const [crop, setCrop] = useState<string>()
  const [cut, setCut] = useState<string>()
  const [view, setView] = useState<number>()
  const draftOf = (id: string) => drafts.photos.find((p) => p.id === id)

  const pick = async (files: File[]) => {
    const added = await drafts.pick(files, { screen, onError: showToast })
    if (!added.length) return
    onChange((old) => [...old, ...added.map((p) => p.id)])
  }
  const close = () => setMenu(undefined)

  return (
    <>
      <div className="strip -mx-4 gap-2 px-4">
        {ids.map((id, i) => (
          <button
            type="button"
            key={id}
            aria-label={`${label}第 ${i + 1} 张，点开可以裁剪或移除`}
            onClick={() => setMenu(id)}
            className="frame press h-21 w-21 shrink-0"
          >
            <Photo id={id} draft={draftOf(id)} />
            {first && !i && (
              <span className="absolute inset-x-0 bottom-0 bg-ink/75 py-px text-center text-[11px] text-white">
                {first}
              </span>
            )}
          </button>
        ))}
        <AddTile label={ids.length ? '再加' : label} busy={drafts.busy} onPick={(files) => void pick(files)} />
      </div>
      {menu && (
        <Sheet title="这张照片" onClose={close}>
          <div className="card rows overflow-hidden">
            <MenuRow
              icon={<IconEye size={21} />}
              onClick={() => {
                setView(ids.indexOf(menu))
                close()
              }}
            >
              看大图
            </MenuRow>
            <MenuRow
              icon={<IconCrop size={21} />}
              onClick={() => {
                setCrop(menu)
                close()
              }}
            >
              裁剪、旋转
            </MenuRow>
            {extra && (
              <MenuRow
                icon={<IconPhotoStar size={21} />}
                onClick={() => {
                  setCut(menu)
                  close()
                }}
              >
                {extra.label}
              </MenuRow>
            )}
            {ids.indexOf(menu) > 0 && (
              <MenuRow
                icon={<IconArrowBarToLeft size={21} />}
                onClick={() => {
                  onChange((old) => [menu, ...old.filter((x) => x !== menu)])
                  close()
                }}
              >
                {first ? `设为${first}` : '移到最前面'}
              </MenuRow>
            )}
            <MenuRow
              danger
              icon={<IconTrash size={21} />}
              onClick={() => {
                onChange((old) => old.filter((x) => x !== menu))
                close()
              }}
            >
              移除
            </MenuRow>
          </div>
        </Sheet>
      )}
      {crop && (
        <CropSheet
          id={crop}
          draft={draftOf(crop)}
          onClose={() => setCrop(undefined)}
          onDone={(photo) => {
            drafts.addPhotos([photo])
            onChange((old) => old.map((x) => (x === crop ? photo.id : x)))
            setCrop(undefined)
          }}
        />
      )}
      {cut && extra && (
        <CropSheet
          id={cut}
          draft={draftOf(cut)}
          onClose={() => setCut(undefined)}
          onDone={(photo) => {
            drafts.addPhotos([photo])
            extra.onDone(photo)
            setCut(undefined)
          }}
        />
      )}
      {view !== undefined && (
        <Viewer ids={ids} start={view} drafts={drafts.photos} onClose={() => setView(undefined)} />
      )}
    </>
  )
}
