import {
  IconBook2,
  IconClipboardList,
  IconPaw,
  IconPlus,
  IconToolsKitchen2,
  type Icon as TablerIcon,
} from '@tabler/icons-react'
import { useState } from 'react'
import { useLocation } from 'wouter'
import { cx } from '@/lib/cx'
import { AddSheet } from './AddSheet'
import { useGo } from './ui'

const TABS: { path: string; label: string; icon: TablerIcon }[] = [
  { path: '/', label: '餐桌', icon: IconToolsKitchen2 },
  { path: '/recipes', label: '菜谱', icon: IconBook2 },
  { path: '/menu', label: '菜单', icon: IconClipboardList },
  { path: '/us', label: '我们', icon: IconPaw },
]
export const TAB_PATHS = TABS.map((t) => t.path)

export function TabBar() {
  const [location] = useLocation()
  const go = useGo()
  const [adding, setAdding] = useState(false)
  const tab = ({ path, label, icon: Glyph }: (typeof TABS)[number]) => {
    const active = location === path
    return (
      <button
        type="button"
        key={path}
        aria-current={active ? 'page' : undefined}
        onClick={() => (active ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go(path, true))}
        className={cx(
          'flex w-15 flex-col items-center gap-0.5 pt-2 pb-1 text-[11px]',
          active ? 'font-semibold text-text' : 'text-mute',
        )}
      >
        <Glyph size={24} stroke={active ? 2.2 : 1.7} className={active ? 'text-tomato-deep' : undefined} />
        {label}
      </button>
    )
  }
  return (
    <>
      <nav
        aria-label="主要页面"
        className="fixed inset-x-0 bottom-0 z-30 border-t-[1.5px] border-ink bg-cream pb-[max(6px,env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto flex max-w-[560px] items-end justify-around">
          {TABS.slice(0, 2).map(tab)}
          <button
            type="button"
            onClick={() => setAdding(true)}
            aria-label="记一顿或存菜谱"
            className="press mb-2 -mt-5 flex h-14 w-14 items-center justify-center rounded-full border-[1.5px] border-ink bg-tomato shadow-[0_3px_0_#4a3b33]"
          >
            <IconPlus size={29} stroke={2.3} />
          </button>
          {TABS.slice(2).map(tab)}
        </div>
      </nav>
      {adding && <AddSheet onClose={() => setAdding(false)} />}
    </>
  )
}
