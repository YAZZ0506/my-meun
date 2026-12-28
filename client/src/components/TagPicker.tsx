// 场景、口味、锅具、菜系：点一下就贴上，也能自己写
import { IconPlus } from '@tabler/icons-react'
import { useState } from 'react'
import { Icon } from '@/art/Art'
import { parseTags } from '@/lib/kitchen'
import { iconForTag, TAG_GROUPS } from '@/lib/presets'
import { Sheet } from './Sheet'
import { useFixedOptions, useHome } from './ui'

export function TagChip({ name, on, onClick }: { name: string; on: boolean; onClick: () => void }) {
  const icon = iconForTag(name)
  return (
    <button type="button" className="chip" aria-pressed={on} onClick={onClick}>
      {icon && <Icon name={icon} size={19} />}
      {name}
    </button>
  )
}

export function TagPicker({
  tags,
  onChange,
  onClose,
}: {
  tags: string[]
  onChange: (tags: string[]) => void
  onClose: () => void
}) {
  const { k } = useHome()
  const [text, setText] = useState('')
  const preset = new Set(TAG_GROUPS.flatMap((g) => g.tags.map((t) => t.name)))
  // 自己起过的标签，别的菜也能接着用
  const own = useFixedOptions(
    k.dishes.flatMap((r) => r.tags),
    tags,
  ).filter((t) => !preset.has(t))
  const toggle = (name: string) => onChange(tags.includes(name) ? tags.filter((t) => t !== name) : [...tags, name])
  const add = () => {
    const next = parseTags(text).map((t) => t.slice(0, 24))
    if (next.length) onChange([...new Set([...tags, ...next])])
    setText('')
  }
  return (
    <Sheet
      title="场景和标签"
      tall
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-main w-full" onClick={onClose}>
          贴好了{tags.length > 0 && ` · ${tags.length} 个`}
        </button>
      }
    >
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          add()
        }}
      >
        <input
          className="field"
          value={text}
          maxLength={60}
          onChange={(e) => setText(e.target.value)}
          placeholder="自己写一个，比如 外婆教的"
          aria-label="自己写标签"
          enterKeyHint="done"
        />
        <button type="submit" className="btn btn-butter !px-4" disabled={!text.trim()} aria-label="加上这个标签">
          <IconPlus size={20} />
        </button>
      </form>
      {[
        ...(own.length ? [{ key: 'own', label: '我们自己的', hint: '', tags: own.map((name) => ({ name })) }] : []),
        ...TAG_GROUPS,
      ].map((group) => (
        <section key={group.key} className="mt-5">
          <h3 className="mb-2 text-[14px] font-semibold">
            {group.label} <span className="ml-1 text-[12px] font-normal text-mute">{group.hint}</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            {group.tags.map((t) => (
              <TagChip key={t.name} name={t.name} on={tags.includes(t.name)} onClick={() => toggle(t.name)} />
            ))}
          </div>
        </section>
      ))}
    </Sheet>
  )
}
