import { STOVE_TOOLS, type Timeline } from '@shared/advice'
import { PEOPLE, type Person } from '@shared/model'

type Stage = Timeline['dishes'][number]['stages'][number]
type Slot = Stage & { dish: number; start: number; end: number; chef?: Person; stove?: number }

/** 模型只拆工序。按趁热吃的优先级从开饭时间倒推，每道菜连续做完，等待时可以腾出人手。 */
export function schedule(plan: Timeline, dinner: string, me: Person, together: boolean, burners: number) {
  const [hour, minute] = dinner.split(':').map(Number)
  const people = together ? [me, ...PEOPLE.filter((id) => id !== me)] : [me]
  const stoves = Array.from({ length: burners }, (_, i) => i + 1)
  const slots: Slot[] = []
  for (const { dish, stages } of plan.dishes) {
    let finish = hour * 60 + minute
    // 整道菜往前挪到冲突之前，不在翻炒、焖煮之间插入额外的空挡。
    for (;;) {
      let end = finish
      const trial: Slot[] = []
      for (let i = stages.length - 1; i >= 0; i--) {
        const stage = stages[i]
        const start = end - stage.minutes
        const busy = slots.filter((s) => s.start < end && s.end > start)
        const needsStove = STOVE_TOOLS.includes(stage.tool)
        const stove = needsStove ? stoves.find((n) => !busy.some((s) => s.stove === n)) : undefined
        const chef = stage.active ? people.find((p) => !busy.some((s) => s.chef === p)) : undefined
        const sameTool = stage.tool !== '无' && busy.some((s) => s.tool === stage.tool)
        if (sameTool || (needsStove && !stove) || (stage.active && !chef)) {
          finish -= end - Math.max(...busy.map((s) => s.start))
          break
        }
        trial.push({ ...stage, dish, start, end, stove, chef })
        end = start
      }
      if (trial.length === stages.length) {
        slots.push(...trial)
        break
      }
    }
  }
  return slots.sort((a, b) => a.start - b.start || a.dish - b.dish)
}

export function kitchenTime(minutes: number) {
  const day = Math.floor(minutes / 1440)
  const time = minutes - day * 1440
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${day === -1 ? '前一天 ' : day < 0 ? `${-day} 天前 ` : ''}${pad(Math.floor(time / 60))}:${pad(time % 60)}`
}
