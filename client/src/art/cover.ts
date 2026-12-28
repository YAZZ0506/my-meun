// 没照片的菜，按菜名和食材拼一张封面：番茄炒蛋就画番茄和鸡蛋，汤装在锅里，主食装在碗里。
// 同一道菜每次画出来都一样。
import type { Course } from '../../../shared/model.ts'
import { INK, type IconKey } from './icons.ts'
import { put } from './scenes.ts'

const TINTS = [
  ['#FFE7B8', '#F1BC63'],
  ['#FBDCD0', '#EC9F88'],
  ['#DCEDD7', '#93C593'],
  ['#DAE7F2', '#94B5D2'],
  ['#E9E2F2', '#B4A4D0'],
  ['#F6E5CF', '#D8A977'],
] as const
const BOWLS = ['#B3CDE2', '#F0795E', '#8DC08B', '#FFD06B', '#FFFFFF'] as const

/** 自己就是一碗/一盘的图标，不用再装一次 */
const SERVED = new Set<IconKey>([
  'rice',
  'noodle',
  'pasta',
  'soup',
  'congee',
  'hotpot',
  'casserole',
  'curry',
  'steamer',
  'salad',
  'sushi',
  'pizza',
  'burger',
  'taco',
  'bento',
  'skewer',
  'cloche',
  'pot',
  'wok',
  'cake',
  'icecream',
  'pudding',
  'cookie',
  'tea',
  'coffee',
  'juice',
  'boba',
  'beer',
  'cola',
  'popcorn',
  'oats',
  'friedegg',
  'roast',
  'dumpling',
  'bread',
  'tortilla',
])
const FALLBACK: Record<Course, IconKey> = {
  meat: 'cloche',
  sea: 'cloche',
  veg: 'wok',
  cold: 'salad',
  soup: 'pot',
  staple: 'rice',
  sweet: 'cake',
  drink: 'juice',
}

export function hash(text: string): number {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619)
  return h >>> 0
}

const W = 3
const shape = (d: string, fill: string) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${W}" stroke-linejoin="round" stroke-linecap="round"/>`
const line = (d: string, color = INK, w = W) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const steam = line('M86 34c-6-6 6-10 0-18M101 30c-6-6 6-10 0-18M116 34c-6-6 6-10 0-18', INK, 2.6)

function pattern(kind: number, id: string, base: string, tone: string): string {
  const tile =
    kind === 0
      ? `<pattern id="${id}" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M0 0H14V28H0Z" fill="${tone}" fill-opacity=".2"/><path d="M0 0H28V14H0Z" fill="${tone}" fill-opacity=".2"/></pattern>`
      : kind === 1
        ? `<pattern id="${id}" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="3.4" fill="#fff" fill-opacity=".75"/><circle cx="20" cy="20" r="3.4" fill="#fff" fill-opacity=".75"/></pattern>`
        : kind === 2
          ? `<pattern id="${id}" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0H10V20H0Z" fill="#fff" fill-opacity=".42"/></pattern>`
          : `<pattern id="${id}" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M12 7V17M7 12H17" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-opacity=".7"/></pattern>`
  return `<defs>${tile}</defs><rect width="200" height="200" fill="${base}"/><rect width="200" height="200" fill="url(#${id})"/>`
}

/** 主料摆开：一样居中，两样并排，三样中间的靠前 */
function spread(icons: IconKey[], floor: number, big: number): string {
  const s = 2.9
  if (icons.length === 1) return put(icons[0], 100 - big / 2, floor - big, big, s)
  if (icons.length === 2) {
    const k = big * 0.8
    return put(icons[0], 98 - k, floor - k, k, s) + put(icons[1], 102, floor - k, k, s)
  }
  const k = big * 0.68
  const m = big * 0.8
  return (
    put(icons[1], 72 - k * 0.68, floor - k - 5, k, s) +
    put(icons[2], 128 - k * 0.32, floor - k - 5, k, s) +
    put(icons[0], 100 - m / 2, floor - m + 4, m, s)
  )
}

/** 可乐鸡翅的主角是鸡翅；只有本来就是饮品时，杯子才当主角 */
const DRINKS = new Set<IconKey>(['tea', 'coffee', 'juice', 'boba', 'beer', 'cola'])

function dish(icons: IconKey[], course: Course, seed: number): string {
  const served = icons.find((i) => SERVED.has(i) && (course === 'drink' || !DRINKS.has(i)))
  if (served) {
    const rest = icons.filter((i) => i !== served && i !== 'rice').slice(0, 2)
    const sides = [rest[0] && put(rest[0], 20, 112, 54, 2.8), rest[1] && put(rest[1], 126, 112, 54, 2.8)]
      .filter(Boolean)
      .join('')
    return put(served, 46, rest.length ? 32 : 44, 108, 3) + sides
  }
  if (course === 'soup')
    return (
      steam +
      spread(icons, 122, 74) +
      line('M40 122C28 118 26 134 38 136M160 122C172 118 174 134 162 136', INK, 5) +
      shape('M44 118H156V146C156 160 146 168 132 168H68C54 168 44 160 44 146Z', '#F0795E') +
      `<rect x="37" y="110" width="126" height="13" rx="6.5" fill="#F79A80" stroke="${INK}" stroke-width="${W}"/>` +
      `<path d="M56 134V148" stroke="#fff" stroke-opacity=".8" stroke-width="4" stroke-linecap="round"/>`
    )
  if (course === 'staple')
    return (
      steam +
      spread(icons, 128, 78) +
      shape('M36 114H164C164 146 138 166 100 166S36 146 36 114Z', BOWLS[seed % BOWLS.length]) +
      line('M44 134C70 144 130 144 156 134', '#fff', 5) +
      shape('M80 164H120V172H80Z', '#FFF6E4')
    )
  if (course === 'sweet')
    return (
      shape('M94 146H106L110 166H90Z', '#FFFFFF') +
      shape('M74 166H126V172H74Z', '#FFFFFF') +
      spread(icons, 136, 84) +
      shape('M32 134H168C168 143 160 147 152 147H48C40 147 32 143 32 134Z', '#F9C6BA')
    )
  // 盘子：先画盘底，菜摆在上面
  return (
    `<ellipse cx="100" cy="148" rx="78" ry="19" fill="#fff" stroke="${INK}" stroke-width="${W}"/><ellipse cx="100" cy="146" rx="56" ry="11" fill="none" stroke="#E6D9CC" stroke-width="2.4"/>` +
    spread(icons, 152, 90)
  )
}

const cache = new Map<string, string>()

export function coverSvg(name: string, icons: IconKey[], course: Course): string {
  const key = `${name}|${icons.join()}|${course}`
  const known = cache.get(key)
  if (known) return known
  const seed = hash(name || 'x')
  const [base, tone] = TINTS[seed % TINTS.length]
  const list = icons.length ? icons : [FALLBACK[course]]
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${pattern((seed >>> 5) % 4, `p${seed.toString(36)}`, base, tone)}<g transform="translate(100 104) scale(1.17) translate(-100 -103)">${dish(list, course, seed >>> 9)}</g></svg>`
  if (cache.size > 500) cache.clear()
  cache.set(key, svg)
  return svg
}
