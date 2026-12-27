import { IconArrowLeft, IconSearch, IconX } from '@tabler/icons-react'
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'wouter'
import type { Person } from '../../shared/model'
import type { Kitchen } from './kitchen'

export const HomeContext = createContext<{ k: Kitchen; me: Person; choose: (id: Person) => void } | null>(null)
export const useHome = () => useContext(HomeContext)!

export function Avatar({ id, size = 40 }: { id: Person; size?: number }) {
  const cat = id === 'm-miao'
  return (
    <svg width={size} height={size} viewBox="0 0 68 68" fill="none" aria-hidden="true" className="avatar">
      <circle cx="34" cy="34" r="34" fill={cat ? '#ffe2cf' : '#fbe7ae'} />
      <g stroke="#4a362b" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2">
        <path d="M12 32L15 13 Q16 9 20 12 L32 22 M56 32L53 13 Q52 9 48 12 L36 22" fill={cat ? '#faa469' : '#c78145'} />
        <ellipse cx="34" cy="38" rx="23" ry="18.5" fill={cat ? '#fffdf7' : '#f3b567'} />
        {cat ? (
          <>
            <path d="M25 23l2 6m7-8v6m9-4-2 6" stroke="#e89254" strokeWidth="3.8" />
            <path d="M6 40l11 1m-10 5 10-2m45-4-11 1m10 5-10-2" strokeWidth="1.8" />
          </>
        ) : (
          <>
            <path d="M18 43q16-12 32 0c-3 16-29 16-32 0" fill="#fffdf7" stroke="none" />
            <path d="M22 30l4-1m20 1-4-1" stroke="#fffdf7" strokeWidth="3.5" />
          </>
        )}
        <g fill="#493326" stroke="none">
          <circle cx="25" cy="37" r="2.3" />
          <circle cx="43" cy="37" r="2.3" />
          <ellipse cx="34" cy="41" rx={cat ? 2.4 : 3.3} ry="2.1" />
          <ellipse cx="20" cy="43" rx="3.4" ry="2.1" fill="#f49b8a" />
          <ellipse cx="48" cy="43" rx="3.4" ry="2.1" fill="#f49b8a" />
        </g>
        <path d="M29 45q2.5 3 5 0 2.5 3 5 0" strokeWidth="1.7" />
      </g>
    </svg>
  )
}

export function Top({ title, back, children }: { title: string; back: string; children?: ReactNode }) {
  return (
    <header className="top">
      <Link className="icon-btn" href={back} replace aria-label="返回">
        <IconArrowLeft />
      </Link>
      <h1>{title}</h1>
      <div className="actions">{children}</div>
    </header>
  )
}

export function Missing({ back = '/' }: { back?: string }) {
  return (
    <div className="empty">
      <p>这条记录暂时找不到，可能还在同步或已被删除。</p>
      <Link href={back} className="btn subtle" replace>
        返回列表
      </Link>
    </div>
  )
}

export function Search({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (s: string) => void
  placeholder: string
}) {
  return (
    <div className="search">
      <IconSearch size={21} />
      <input
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        enterKeyHint="search"
      />
      {value && (
        <button type="button" aria-label="清空搜索" onClick={() => onChange('')}>
          <IconX size={19} />
        </button>
      )}
    </div>
  )
}

export function Modal({
  title,
  close,
  children,
  className = '',
}: {
  title: string
  close: () => void
  children: ReactNode
  className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={`modal ${className}`}
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="modal-body">
        <div className="modal-title">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" aria-label="关闭" onClick={close}>
            <IconX />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function notify(text: string) {
  window.dispatchEvent(new CustomEvent('kitchen:toast', { detail: text }))
}

export function Toast() {
  const [text, setText] = useState('')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const show = (e: Event) => {
      setText((e as CustomEvent<string>).detail)
      clearTimeout(timer)
      timer = setTimeout(() => setText(''), 3000)
    }
    window.addEventListener('kitchen:toast', show)
    return () => {
      window.removeEventListener('kitchen:toast', show)
      clearTimeout(timer)
    }
  }, [])
  return text ? (
    <div role="status" className="toast">
      {text}
    </div>
  ) : null
}
