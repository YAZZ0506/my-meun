import { type ComponentProps, useLayoutEffect, useRef } from 'react'

/** 跟着内容长高的输入框 */
export function AutoText({ value, ...props }: ComponentProps<'textarea'> & { value: string }) {
  const box = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return <textarea ref={box} rows={1} value={value} {...props} />
}
