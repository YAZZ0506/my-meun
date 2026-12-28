// 从菜谱里挑几道；没存过的直接写菜名
import { IconCheck, IconPlus } from '@tabler/icons-react'
import { useDeferredValue, useState } from 'react'
import type { Recipe } from '@shared/model'
import { Icon } from '@/art/Art'
import { cx } from '@/lib/cx'
import { courseOf, matches } from '@/lib/kitchen'
import { COURSES } from '@/lib/presets'
import type { Course } from '@shared/model'
import { Sheet } from './Sheet'
import { ChipStrip, DishCover, NameArt, SearchField, useHome } from './ui'

export type Choice = Recipe | string
const keyOf = (c: Choice) => (typeof c === 'string' ? c : c.id)

export function DishPicker({
  title,
  action,
  taken = [],
  suggested = [],
  onClose,
  onDone,
}: {
  title: string
  action: string
  taken?: string[]
  suggested?: Recipe[]
  onClose: () => void
  onDone: (choices: Choice[]) => void
}) {
  const { k } = useHome()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Choice[]>([])
  const [filter, setFilter] = useState<Course | 'wanted' | ''>('')
  const term = useDeferredValue(query.trim())
  const used = new Set(taken)
  const first = new Set(suggested.map((r) => r.id))
  const list = [...suggested, ...k.dishes.filter((r) => !first.has(r.id))].filter(
    (r) => matches(r, term) && (!filter || (filter === 'wanted' ? r.wanted : courseOf(r) === filter)),
  )
  const fresh =
    term && ![...k.dishes.map((r) => r.name), ...picked.map((p) => (typeof p === 'string' ? p : p.name))].includes(term)
  const present = COURSES.filter((c) => k.dishes.some((r) => courseOf(r) === c.key))

  const toggle = (choice: Choice) =>
    setPicked((old) =>
      old.some((p) => keyOf(p) === keyOf(choice)) ? old.filter((p) => keyOf(p) !== keyOf(choice)) : [...old, choice],
    )

  return (
    <Sheet
      title={title}
      tall
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-main w-full" disabled={!picked.length} onClick={() => onDone(picked)}>
          {picked.length ? `${action} · ${picked.length} 道` : action}
        </button>
      }
    >
      <SearchField value={query} onChange={setQuery} placeholder="搜菜谱，或者直接写菜名" />
      {k.dishes.length > 6 && (
        <ChipStrip className="mt-3" label="筛选">
          <button type="button" className="chip" aria-pressed={!filter} onClick={() => setFilter('')}>
            全部
          </button>
          <button
            type="button"
            className="chip"
            aria-pressed={filter === 'wanted'}
            onClick={() => setFilter(filter === 'wanted' ? '' : 'wanted')}
          >
            <Icon name="heart" size={18} />
            想做
          </button>
          {present.map((c) => (
            <button
              type="button"
              key={c.key}
              className="chip"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(filter === c.key ? '' : c.key)}
            >
              <Icon name={c.icon} size={18} />
              {c.label}
            </button>
          ))}
        </ChipStrip>
      )}
      <div className="mt-3 grid grid-cols-3 gap-x-2.5 gap-y-3">
        {fresh && (
          <button
            type="button"
            onClick={() => {
              toggle(term.slice(0, 80))
              setQuery('')
            }}
            className="press flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-ink bg-tomato-soft px-2 text-center text-[13px]"
          >
            <IconPlus size={24} />
            <span className="line-clamp-2">加「{term}」</span>
          </button>
        )}
        {picked
          .filter((p) => typeof p === 'string')
          .map((name) => (
            <Tile key={name} name={name} on onClick={() => toggle(name)}>
              <NameArt name={name} />
            </Tile>
          ))}
        {list.map((r) => {
          const inside = used.has(r.id)
          return (
            <Tile
              key={r.id}
              name={r.name}
              on={inside || picked.some((p) => keyOf(p) === r.id)}
              note={inside ? '已经有了' : first.has(r.id) ? '菜单上的' : undefined}
              disabled={inside}
              onClick={() => toggle(r)}
            >
              <DishCover recipe={r} />
            </Tile>
          )
        })}
      </div>
      {!k.dishes.length && !term && (
        <p className="mt-3 text-center text-[14px] leading-relaxed text-mute">
          还没存过菜谱。在上面写个菜名就行，做法以后再补。
        </p>
      )}
    </Sheet>
  )
}

function Tile({
  name,
  on,
  note,
  disabled,
  onClick,
  children,
}: {
  name: string
  on: boolean
  note?: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cx('press min-w-0 text-left', disabled && 'opacity-55')}
    >
      <span className={cx('frame block aspect-square', on && 'outline-3 outline-offset-1 outline-tomato')}>
        {children}
        {on && (
          <span className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-cream">
            <IconCheck size={15} stroke={3} />
          </span>
        )}
        {note && (
          <span className="absolute inset-x-0 bottom-0 bg-ink/75 py-px text-center text-[11px] text-white">{note}</span>
        )}
      </span>
      <span className="mt-1 block truncate text-[13px]">{name}</span>
    </button>
  )
}
