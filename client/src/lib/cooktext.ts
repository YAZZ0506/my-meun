// 读懂一步做法：里面的时间可以点开计时，温度顺手换算，用到哪些食材也标出来。
import { chineseNumber } from '../../../shared/amounts.ts'
import type { Ingredient } from '../../../shared/model.ts'
import { foodOf, foodsIn } from './foods.ts'

export type Piece =
  | { type: 'text'; text: string }
  | { type: 'timer'; text: string; seconds: number }
  | { type: 'temp'; text: string; alt: string }

const CN = '[一二两三四五六七八九十]+'
const TIME = new RegExp(
  [
    // 3-5 分钟、1.5 小时、30 秒、2 个半小时、20 min
    String.raw`(\d+(?:\.\d+)?)(?:\s*[-~～–—至到]\s*\d+(?:\.\d+)?)?\s*(?:个)?(半)?\s*(小时|钟头|分钟|分(?![之熟成钟量层开])|秒钟?|hours?|hrs?|minutes?|mins?|seconds?|secs?)(半)?`,
    // 十五分钟、一个半小时、两三分钟、一刻钟
    String.raw`(${CN})\s*(?:个)?(半)?\s*(小时|钟头|分钟|秒钟?|刻钟)(半)?`,
    // 半小时、半个钟头
    String.raw`(半)\s*个?\s*(小时|钟头|分钟)`,
  ].join('|'),
  'gi',
)
const TEMP = /(\d{2,3})\s*(?:°\s*([CF])|([℃℉])|度(?:\s*([CF]))?|º\s*([CF])?)/gi

const unitSeconds = (unit: string) =>
  /^(小时|钟头|h)/i.test(unit) ? 3600 : /^刻钟/.test(unit) ? 900 : /^(分|m)/i.test(unit) ? 60 : 1

/** 「两三」「十五」：约数取小的那个，早点提醒总比糊了好 */
function cn(text: string): number {
  if (text.length > 1 && !text.includes('十')) return chineseNumber(text[0]) ?? 0
  return chineseNumber(text) ?? 0
}

/** 超过 4 小时的（腌一夜、发酵）只当文字，不给计时 */
const MAX_TIMER = 4 * 3600

const near5 = (n: number) => Math.round(n / 5) * 5

export function readStep(text: string): Piece[] {
  const marks: { at: number; end: number; piece: Piece }[] = []
  for (const m of text.matchAll(TIME)) {
    let seconds = 0
    if (m[9]) seconds = unitSeconds(m[10]) / 2
    else {
      const unit = unitSeconds(m[3] ?? m[7])
      seconds = (m[1] ? Number(m[1]) : cn(m[5])) * unit + (m[2] || m[4] || m[6] || m[8] ? unit / 2 : 0)
    }
    if (seconds >= 5 && seconds <= MAX_TIMER)
      marks.push({
        at: m.index,
        end: m.index + m[0].length,
        piece: { type: 'timer', text: m[0], seconds: Math.round(seconds) },
      })
  }
  for (const m of text.matchAll(TEMP)) {
    const n = Number(m[1])
    const mark = (m[2] ?? m[3] ?? m[4] ?? m[5] ?? '').toUpperCase().replace('℃', 'C').replace('℉', 'F')
    // 只写了「度」：260 以下当摄氏
    const isF = mark ? mark === 'F' : n > 260
    if ((!mark && n < 60) || n < 30) continue
    const alt = isF ? `${near5(((n - 32) * 5) / 9)}℃` : `${near5((n * 9) / 5 + 32)}°F`
    marks.push({ at: m.index, end: m.index + m[0].length, piece: { type: 'temp', text: m[0], alt } })
  }
  marks.sort((a, b) => a.at - b.at)
  const pieces: Piece[] = []
  let at = 0
  for (const mark of marks) {
    if (mark.at < at) continue
    if (mark.at > at) pieces.push({ type: 'text', text: text.slice(at, mark.at) })
    pieces.push(mark.piece)
    at = mark.end
  }
  if (at < text.length) pieces.push({ type: 'text', text: text.slice(at) })
  return pieces
}

export const timersIn = (text: string) => readStep(text).filter((p) => p.type === 'timer')

/** 这一步用到的食材：说到「葱花」也算小葱，说到「腌料」就是腌料那一组 */
export function ingredientsIn(text: string, all: Ingredient[]): Ingredient[] {
  const foods = foodsIn(text)
  return all.filter((item) => {
    if (item.group && text.includes(item.group)) return true
    if (item.name.length > 1 && text.includes(item.name)) return true
    const food = foodOf(item.name)
    return !!food && foods.has(food)
  })
}

/** 90 → 1:30，3725 → 1:02:05 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const pad = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(s / 3600)
  const m = Math.floor(s / 60) % 60
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** 45 → 45 分钟，90 → 1.5 小时，100 → 1 小时 40 分 */
export function minutesText(minutes: number): string {
  if (!minutes) return ''
  if (minutes < 60) return `${minutes} 分钟`
  if (minutes % 30 === 0) return `${minutes / 60} 小时`
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`
}
