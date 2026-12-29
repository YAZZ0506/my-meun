import { IconArrowRight, IconChevronDown, IconPlus, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import type { Timeline } from '@shared/advice'
import type { Plan, Recipe, Source } from '@shared/model'
import { api } from '@/lib/api'
import { minutesText } from '@/lib/cooktext'
import { cooksFor, isCooked, sourceTab } from '@/lib/kitchen'
import { methodText } from '@/lib/review'
import { kitchenTime, schedule } from '@/lib/timeline'
import { useAnalysis } from './Analysis'
import { type Choice, DishPicker } from './DishPicker'
import { Sheet } from './Sheet'
import { DishCover, Face, NameArt, Segmented, Stepper, useHome } from './ui'

interface Dish {
  name: string
  recipe?: Recipe
  source?: Source
}

export function TimelineSheet({ plans, onClose }: { plans: Plan[]; onClose: () => void }) {
  const { k, me } = useHome()
  const pick = (choice: Choice): Dish => {
    if (typeof choice === 'string') return { name: choice }
    const last = cooksFor(k, choice)[0]?.source.id
    const source = choice.sources.find((s) => s.id === last) ?? choice.sources[0]
    return { name: choice.name, recipe: choice, source }
  }
  const [dishes, setDishes] = useState(() =>
    plans.filter((p) => !isCooked(k, p)).map((p) => pick(k.recipes.get(p.recipeId) ?? p.name)),
  )
  const [picking, setPicking] = useState(false)
  const [time, setTime] = useState('19:00')
  const [burners, setBurners] = useState(2)
  const [team, setTeam] = useState<'solo' | 'both'>('both')
  const { busy, result, status, run, clear } = useAnalysis<Timeline>('正在拆解每道菜的工序')
  const start = () =>
    void run(() =>
      api.timeline(dishes.map(({ name, source }) => ({ name, method: source ? methodText(source) : null }))),
    )
  const slots = result && time ? schedule(result, time, me, team === 'both', burners) : []
  return (
    <Sheet
      title="出餐时间线"
      tall
      onClose={onClose}
      footer={
        result ? (
          <button type="button" className="btn w-full" onClick={clear}>
            重新选菜
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-main w-full"
            disabled={!time || !dishes.length || busy}
            onClick={start}
          >
            {busy ? '安排中…' : dishes.length ? `安排这 ${dishes.length} 道菜` : '先选几道菜'}
          </button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <details className="card group px-3.5" open={!result}>
          <summary
            className={
              result
                ? 'flex min-h-11 cursor-pointer items-center gap-2 text-[14px] [&::-webkit-details-marker]:hidden'
                : 'hidden'
            }
          >
            <span className="flex-1">
              {burners} 个灶 · {team === 'both' ? '两人分工' : '我来做'}
            </span>
            <span className="font-medium text-mint-deep">调整时间和分工</span>
            <IconChevronDown size={17} className="text-mint-deep transition-transform group-open:rotate-180" />
          </summary>
          <div className="rows">
            <label className="flex items-center justify-between py-2 text-[15px] font-medium">
              几点开饭
              <input
                type="time"
                aria-label="开饭时间"
                className="num min-h-10 max-w-[60%] rounded-xl bg-butter-soft px-3 font-semibold focus:ring-2 focus:ring-butter"
                value={time}
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            <div className="flex items-center justify-between py-2.5 text-[15px] font-medium">
              可用灶眼
              <Stepper label="灶眼" unit="个灶" value={burners} onChange={setBurners} max={6} />
            </div>
            <div className="py-2.5">
              <Segmented
                label="谁下厨"
                value={team}
                onChange={setTeam}
                options={[
                  { value: 'solo', label: '我来做' },
                  { value: 'both', label: '两人分工' },
                ]}
              />
            </div>
          </div>
        </details>
        {status}
        {!result ? (
          <>
            <div className="flex items-center justify-between">
              <h3 className="text-[16px] font-semibold">这顿做什么</h3>
              <button
                type="button"
                className="btn btn-small btn-butter"
                disabled={busy}
                onClick={() => setPicking(true)}
              >
                <IconPlus size={17} /> 选菜
              </button>
            </div>
            {dishes.length ? (
              <ul className="card rows -mt-1">
                {dishes.map(({ name, source, recipe }, i) => (
                  <li key={i} className="flex items-center gap-2.5 py-2 pr-1 pl-2.5">
                    <div className="frame h-12 w-12 shrink-0 !rounded-xl">
                      {recipe ? <DishCover recipe={recipe} /> : <NameArt name={name} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{name}</p>
                      {source && recipe && recipe.sources.length > 1 ? (
                        <select
                          aria-label={`${name}的做法`}
                          className="block max-w-full truncate rounded-md bg-cream py-1"
                          value={source.id}
                          disabled={busy}
                          onChange={(e) =>
                            setDishes(
                              dishes.map((d, n) =>
                                n === i ? { ...d, source: recipe.sources.find((s) => s.id === e.target.value) } : d,
                              ),
                            )
                          }
                        >
                          {recipe.sources.map((s) => (
                            <option key={s.id} value={s.id}>
                              {sourceTab(s, recipe.sources)}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="text-[13px] text-mute">
                          {source && source.steps.some((s) => s.text)
                            ? `${source.servings} 人份 · ${minutesText(source.minutes) || '按步骤估时'}`
                            : '按家常做法估算'}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`这次不排${name}`}
                      className="flex h-11 w-11 shrink-0 items-center justify-center text-mute"
                      disabled={busy}
                      onClick={() => setDishes(dishes.filter((_, n) => n !== i))}
                    >
                      <IconX size={19} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-2xl border border-dashed border-faint px-4 py-5 text-center text-[15px] text-mute">
                从菜谱挑几道，也可以直接写菜名。
              </p>
            )}
            <p className="text-[14px] leading-relaxed text-mute">
              只把选中的菜名和做法文字交给 Cursor 拆工序，不改菜单。每种锅具按一口算，电器不占灶。
            </p>
          </>
        ) : !time ? (
          <p className="text-tomato-deep">请先填写开饭时间。</p>
        ) : (
          <>
            <div className="flex items-center justify-around rounded-2xl bg-[#54685b] px-3 py-3 text-center text-cream">
              <div>
                <p className="text-[13px]">开始备菜</p>
                <p className="num text-[22px] font-semibold">{kitchenTime(slots[0].start)}</p>
              </div>
              <IconArrowRight size={22} />
              <div>
                <p className="text-[13px]">开饭</p>
                <p className="num text-[22px] font-semibold">{time}</p>
              </div>
            </div>
            <p className="text-[13px] text-mute">时间为估算，调整后会在本机重新安排。</p>
            <ol aria-label="出餐安排">
              {slots.map((slot, i) => (
                <li key={i} className="flex gap-3">
                  <div className="num w-14 shrink-0 text-right">
                    <p className="font-semibold">{kitchenTime(slot.start)}</p>
                    <p className="text-[13px] text-mute">{kitchenTime(slot.end)}</p>
                  </div>
                  <div className="relative min-w-0 flex-1 border-l-2 border-dash pb-5 pl-4">
                    <span className="absolute top-1.5 -left-[7px] h-3 w-3 rounded-full border border-ink bg-butter" />
                    <h3 className="font-semibold">{dishes[slot.dish - 1].name}</h3>
                    <p className="mt-0.5 text-[15px]">{slot.action}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13px] text-mute [overflow-wrap:anywhere]">
                      {slot.chef ? (
                        <span className="flex items-center gap-1 text-mint-deep">
                          <Face id={slot.chef} size={23} />
                          {k.names[slot.chef]}
                        </span>
                      ) : (
                        '等待'
                      )}
                      {slot.tool !== '无' && <span>· {slot.tool}</span>}
                      <span>· {minutesText(slot.minutes)}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </>
        )}
      </div>
      {picking && (
        <DishPicker
          title="选这顿要做的菜"
          action="排进时间线"
          taken={dishes.map((d) => d.recipe?.id ?? d.name)}
          onClose={() => setPicking(false)}
          onDone={(choices) => {
            setDishes([...dishes, ...choices.map(pick)])
            setPicking(false)
          }}
        />
      )}
    </Sheet>
  )
}
