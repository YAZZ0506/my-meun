import { IconBook2, IconCameraPlus, IconChevronRight, IconPencil, IconPhotoPlus } from '@tabler/icons-react'
import { Icon } from '@/art/Art'
import { handOver } from '@/lib/handoff'
import { PhotoInput } from './photos'
import { Sheet } from './Sheet'
import { useGo } from './ui'

/** 底下中间的「+」：拍一张就能记，或者存菜谱 */
export function AddSheet({ onClose }: { onClose: () => void }) {
  const go = useGo()
  const open = (to: string) => {
    onClose()
    go(to)
  }
  const row = 'flex w-full items-center gap-3 px-4 py-3.5 text-left text-[15px]'
  return (
    <Sheet title="记点什么" onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        <PhotoInput
          label="拍照或选照片，记一顿饭"
          onPick={(files) => {
            handOver(files)
            open('/meals/new')
          }}
          className="card press flex flex-col items-center gap-1 !bg-tomato-soft px-3 pt-5 pb-4 text-center"
        >
          <Icon name="camera" size={64} />
          <span className="mt-1 flex items-center gap-1 text-[17px] font-semibold">
            <IconCameraPlus size={19} />
            拍一顿饭
          </span>
          <span className="text-[13px] text-mute">拍一张或选照片</span>
        </PhotoInput>
        <button
          type="button"
          onClick={() => open('/recipes/new')}
          className="card press flex flex-col items-center gap-1 !bg-butter-soft px-3 pt-5 pb-4 text-center"
        >
          <Icon name="wok" size={64} />
          <span className="mt-1 flex items-center gap-1 text-[17px] font-semibold">
            <IconBook2 size={19} />
            存一道菜谱
          </span>
          <span className="text-[13px] text-mute">自己写或贴进来</span>
        </button>
      </div>
      <div className="card rows mt-3 overflow-hidden">
        <button type="button" className={row} onClick={() => open('/meals/new')}>
          <IconPencil size={21} />
          <span className="flex-1">没拍照，直接写这一顿</span>
          <IconChevronRight size={18} className="text-faint" />
        </button>
        <button type="button" className={row} onClick={() => open('/meals/import')}>
          <IconPhotoPlus size={21} />
          <span className="flex-1">
            从相册补记以前的饭
            <span className="block text-[13px] text-mute">一次选很多张，按拍摄时间自动分成一顿一顿</span>
          </span>
          <IconChevronRight size={18} className="text-faint" />
        </button>
      </div>
    </Sheet>
  )
}
