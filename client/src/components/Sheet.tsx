// 从底部弹出的面板。放在 #root 外面，打开时把底下的页面整个设成 inert，焦点就不会跑出去
import { IconX } from '@tabler/icons-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cx } from '@/lib/cx'

let open = 0
function lockPage() {
  const root = document.getElementById('root')!
  open++
  root.inert = true
  document.documentElement.style.overflow = 'hidden'
  return () => {
    open--
    if (open) return
    root.inert = false
    document.documentElement.style.overflow = ''
  }
}

export function useOverlay(onClose: () => void) {
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const before = document.activeElement
    const unlock = lockPage()
    const depth = open
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open === depth && !e.isComposing) close.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      unlock()
      if (before instanceof HTMLElement) before.focus({ preventScroll: true })
    }
  }, [])
}

export function Sheet({
  onClose,
  title,
  children,
  footer,
  tall,
}: {
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
  tall?: boolean
}) {
  useOverlay(onClose)
  const panel = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus({ preventScroll: true })
  }, [])
  return createPortal(
    <div
      className="fixed inset-0 z-40 flex items-end justify-center text-text"
      style={{ paddingBottom: 'var(--keyboard)' }}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="关闭"
        className="anim-fade absolute inset-0 cursor-default bg-ink/40"
        onClick={onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={cx(
          'anim-sheet sheet-panel relative flex w-full max-w-[560px] flex-col border-[1.5px] border-b-0 bg-cream outline-none',
          tall && 'h-full',
          expanded && 'sheet-expanded',
        )}
      >
        <div className="sheet-heading flex shrink-0 items-center gap-2 px-4 pb-2.5">
          <span className="w-9" />
          <h2 className="min-w-0 flex-1 truncate text-center text-[17px] font-semibold">{title}</h2>
          <button
            type="button"
            aria-label="关闭"
            onClick={onClose}
            className="press flex h-9 w-9 items-center justify-center rounded-full text-mute"
          >
            <IconX size={22} />
          </button>
        </div>
        <div
          onScroll={(e) => {
            // 展开后内容可能刚好放得下，不能因为滚动位置归零就立刻收回。
            if (!expanded && e.currentTarget.scrollTop > 0) setExpanded(true)
          }}
          className={cx(
            'min-h-0 flex-1 overflow-y-auto overscroll-contain px-4',
            footer ? 'pb-3' : 'pb-[max(18px,env(safe-area-inset-bottom))]',
          )}
        >
          {children}
        </div>
        {footer && (
          <div className="shrink-0 border-t border-dash px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

/** 删东西之前问一句 */
export function Confirm({
  title,
  body,
  action,
  onConfirm,
  onClose,
}: {
  title: string
  body?: string
  action: string
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      {body && <p className="mb-5 text-center text-[15px] leading-relaxed text-mute">{body}</p>}
      <div className="flex gap-3">
        <button type="button" className="btn flex-1" onClick={onClose}>
          先不
        </button>
        <button
          type="button"
          className="btn btn-main flex-1"
          onClick={() => {
            onClose()
            onConfirm()
          }}
        >
          {action}
        </button>
      </div>
    </Sheet>
  )
}
