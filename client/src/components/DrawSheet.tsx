// 今天吃什么：盖着的餐盘，掀开看是哪道
import dayjs from 'dayjs'
import { useMemo, useState } from 'react'
import type { Recipe } from '@shared/model'
import { DrawScene, Icon } from '@/art/Art'
import type { IconKey } from '@/art/icons'
import { messageOf } from '@/lib/api'
import { ago, cooksFor, courseOf, type Kitchen, minutesOf, newPlan, today } from '@/lib/kitchen'
import { minutesText } from '@/lib/cooktext'
import { save } from '@/lib/sync'
import { Sheet } from './Sheet'
import { showToast } from './Toast'
import { ChipStrip, DishCover, useGo, useHome } from './ui'

type Filter = 'any' | 'wanted' | 'quick' | 'long' | 'meat' | 'veg' | 'soup' | 'staple'
const FILTERS: { key: Filter; label: string; icon: IconKey }[] = [
  { key: 'any', label: '都行', icon: 'cloche' },
  { key: 'wanted', label: '想做的', icon: 'heart' },
  { key: 'quick', label: '30 分钟内', icon: 'flash' },
  { key: 'long', label: '好久没做', icon: 'moon' },
  { key: 'meat', label: '来点肉', icon: 'pork' },
  { key: 'veg', label: '清淡点', icon: 'leafy' },
  { key: 'soup', label: '喝汤', icon: 'soup' },
  { key: 'staple', label: '主食', icon: 'noodle' },
]

const idleDays = (k: Kitchen, r: Recipe) => {
  const last = cooksFor(k, r)[0]
  return last ? dayjs().diff(dayjs(last.at), 'day') : 60
}
function fits(k: Kitchen, r: Recipe, filter: Filter) {
  if (filter === 'any') return !['sweet', 'drink'].includes(courseOf(r))
  if (filter === 'wanted') return r.wanted
  if (filter === 'quick') return minutesOf(r) > 0 && minutesOf(r) <= 30
  if (filter === 'long') return cooksFor(k, r).length > 0 && idleDays(k, r) >= 30
  if (filter === 'meat') return ['meat', 'sea'].includes(courseOf(r))
  if (filter === 'veg') return ['veg', 'cold'].includes(courseOf(r))
  return courseOf(r) === filter
}

export function DrawSheet({ onClose }: { onClose: () => void }) {
  const { k, me, duo } = useHome()
  const go = useGo()
  const [filter, setFilter] = useState<Filter>('any')
  const [state, setState] = useState<'closed' | 'shaking' | 'open'>('closed')
  const [dish, setDish] = useState<Recipe>()
  const [seen, setSeen] = useState<string[]>([])
  const pool = useMemo(() => {
    const list = k.dishes.filter((r) => fits(k, r, filter))
    return list.length || filter !== 'any' ? list : k.dishes
  }, [k, filter])

  const draw = () => {
    const rest = pool.filter((r) => !seen.includes(r.id))
    const from = rest.length ? rest : pool
    // 越久没做越容易抽到，想做的再加一点
    const weight = (r: Recipe) => (6 + Math.min(60, idleDays(k, r))) * (r.wanted ? 1.6 : 1)
    let left = Math.random() * from.reduce((sum, r) => sum + weight(r), 0)
    const next = from.find((r) => (left -= weight(r)) <= 0) ?? from[0]
    setSeen(rest.length ? [...seen, next.id] : [next.id])
    setState('shaking')
    setTimeout(() => {
      setDish(next)
      setState('open')
    }, 850)
  }
  const take = async () => {
    if (!dish) return
    try {
      await save([newPlan(today(), dish, me)])
      showToast(`${dish.name}，排进今天了`)
      onClose()
    } catch (e) {
      showToast(messageOf(e))
    }
  }
  const last = dish && cooksFor(k, dish)[0]

  return (
    <Sheet title="今天吃什么" onClose={onClose}>
      <ChipStrip label="想吃哪种">
        {FILTERS.map((f) => (
          <button
            type="button"
            key={f.key}
            className="chip"
            aria-pressed={filter === f.key}
            onClick={() => {
              setFilter(f.key)
              setSeen([])
              setState('closed')
            }}
          >
            <Icon name={f.icon} size={18} />
            {f.label}
          </button>
        ))}
      </ChipStrip>
      <div className="flex flex-col items-center pt-6 pb-2">
        {state === 'open' && dish ? (
          <div key={dish.id} className="anim-page flex w-full flex-col items-center">
            <div className="frame h-52 w-52">
              <DishCover recipe={dish} />
            </div>
            <h3 className="mt-3 text-[22px] font-semibold">{dish.name}</h3>
            <p className="mt-0.5 text-[14px] text-mute">
              {[minutesText(minutesOf(dish)), last ? `上次 ${ago(last.at)}` : '还没做过'].filter(Boolean).join(' · ')}
            </p>
          </div>
        ) : (
          <div className="flex h-[17.4rem] w-full flex-col items-center justify-center">
            <DrawScene duo={duo} shaking={state === 'shaking'} className="w-full max-w-[290px]" />
            <p className="mt-2 text-[14px] text-mute">
              {pool.length ? `${pool.length} 道菜里挑一道` : '菜谱里还没有这样的菜，换个条件试试'}
            </p>
          </div>
        )}
      </div>
      {state === 'open' && dish ? (
        <div className="mt-3 flex flex-col gap-3">
          <button type="button" className="btn btn-main" onClick={take}>
            就吃这个
          </button>
          <div className="flex gap-3">
            <button type="button" className="btn flex-1" onClick={draw}>
              换一道
            </button>
            <button
              type="button"
              className="btn flex-1"
              onClick={() => {
                onClose()
                go(`/recipes/${dish.id}`)
              }}
            >
              看做法
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-main mt-3 w-full"
          disabled={!pool.length || state === 'shaking'}
          onClick={draw}
        >
          掀开看看
        </button>
      )}
    </Sheet>
  )
}
