// 没写完就离开的内容：列表页上提醒一下，点了接着写
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useLocation, useSearch } from 'wouter'
import { ID_PATTERN } from '@shared/model'
import { db } from '@/lib/db'
import { newId } from '@/lib/kitchen'
import { Sheet } from './Sheet'
import { useGo, useHome } from './ui'

type Kind = 'meal' | 'recipe'

/** 新建页面的编号放进地址里，页面被系统清掉重开时还能对上草稿 */
export function useDraftId(existing?: string) {
  const [path, navigate] = useLocation()
  const search = useSearch()
  const [id] = useState(() => {
    if (existing) return existing
    const query = new URLSearchParams(window.location.search)
    const known = query.get('draft')
    if (known && ID_PATTERN.test(known)) return known
    const next = newId()
    query.set('draft', next)
    // 快捷指令从 # 后面带进来的文案要留着给页面读
    queueMicrotask(() =>
      navigate(`${path}?${query}${window.location.hash}`, { replace: true, state: window.history.state }),
    )
    return next
  })
  return { id, query: new URLSearchParams(search) }
}

export function Unfinished({ kind, describe }: { kind: Kind; describe: (data: unknown) => string }) {
  const { k } = useHome()
  const go = useGo()
  const drafts = useLiveQuery(() => db.drafts.where('id').startsWith(`${kind}:`).toArray(), [kind], [])
  if (!drafts.length) return null
  return (
    <div className="mb-3 flex flex-col gap-2">
      {drafts.map((draft) => {
        const id = draft.id.slice(kind.length + 1)
        const known = kind === 'meal' ? k.meals.has(id) : k.recipes.has(id)
        const base = kind === 'meal' ? '/meals' : '/recipes'
        return (
          <div
            key={draft.id}
            className="flex items-center gap-2 rounded-2xl border-[1.5px] border-dashed border-ink bg-white py-2 pr-2 pl-3.5 text-[14px]"
          >
            <span className="min-w-0 flex-1 truncate">
              没写完：<b className="font-semibold">{describe(draft.data)}</b>
            </span>
            <button type="button" className="px-2 py-1.5 text-mute" onClick={() => void db.drafts.delete(draft.id)}>
              丢掉
            </button>
            <button
              type="button"
              className="btn btn-small btn-butter"
              onClick={() => go(known ? `${base}/${id}/edit` : `${base}/new?draft=${id}`)}
            >
              接着写
            </button>
          </div>
        )
      })}
    </div>
  )
}

/** 改了东西没保存就要走 */
export function LeaveSheet({
  onSave,
  onKeep,
  onDrop,
  onClose,
}: {
  onSave: () => void
  onKeep: () => void
  onDrop: () => void
  onClose: () => void
}) {
  return (
    <Sheet title="还没保存" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <button type="button" className="btn btn-main" onClick={onSave}>
          保存
        </button>
        <button type="button" className="btn" onClick={onKeep}>
          先放着，回头接着写
        </button>
        <button type="button" className="btn border-transparent bg-transparent text-tomato-deep" onClick={onDrop}>
          不要这次的改动
        </button>
      </div>
    </Sheet>
  )
}
