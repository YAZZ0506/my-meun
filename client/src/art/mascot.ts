// 喵汪头像：线条和配色沿用喵汪账本，另外加了厨师帽、围裙身子和几种表情。
// 头画在 64×64 的格子里；厨师帽戴在两只耳朵正中间，所以带帽子时画面往上多留 14 格。
import { INK } from './icons.ts'

export type AvatarId = 'dog-shiba' | 'dog-corgi' | 'dog-choco' | 'cat-orange' | 'cat-tuxedo' | 'cat-blue'
export type Mood = 'happy' | 'sleep' | 'yum' | 'love' | 'meh' | 'sad' | 'wow'

export interface AvatarDef {
  kind: 'dog' | 'cat'
  label: string
  ear: string
  fur: string
  muzzle?: string
  stripe?: string
  cap?: string
  /** 图表里的颜色 */
  color: string
  /** 卡片底色 */
  tint: string
  /** 在浅色底上写字用的深色 */
  deep: string
}

export const AVATARS: Record<AvatarId, AvatarDef> = {
  'cat-orange': {
    kind: 'cat',
    label: '橘猫',
    ear: '#F4B183',
    fur: '#FFFFFF',
    stripe: '#E9965F',
    color: '#F4B6A6',
    tint: '#FBE3DA',
    deep: '#8E3B2C',
  },
  'cat-tuxedo': {
    kind: 'cat',
    label: '奶牛猫',
    ear: '#4A4542',
    fur: '#FFFFFF',
    cap: '#4A4542',
    color: '#BDB6D3',
    tint: '#E9E6F2',
    deep: '#46405E',
  },
  'cat-blue': {
    kind: 'cat',
    label: '蓝猫',
    ear: '#9AA8BA',
    fur: '#DCE2EA',
    color: '#A9C3DE',
    tint: '#E3EDF7',
    deep: '#2F4A66',
  },
  'dog-shiba': {
    kind: 'dog',
    label: '柴犬',
    ear: '#F2B66D',
    fur: '#FCE3C0',
    muzzle: '#FFFFFF',
    color: '#F6CF7E',
    tint: '#FCEBC5',
    deep: '#7A4E0D',
  },
  'dog-corgi': {
    kind: 'dog',
    label: '柯基',
    ear: '#E58A55',
    fur: '#FFFFFF',
    muzzle: '#FFFFFF',
    color: '#F2A97E',
    tint: '#FBE1CF',
    deep: '#8A3F14',
  },
  'dog-choco': {
    kind: 'dog',
    label: '巧克力',
    ear: '#9C6B4E',
    fur: '#E8C9A9',
    muzzle: '#FFF4E6',
    color: '#D2AB88',
    tint: '#F3E3D3',
    deep: '#5E3A22',
  },
}
export const AVATAR_IDS = Object.keys(AVATARS) as AvatarId[]

const BLUSH = '#F4A3A0'
const TONGUE = '#F08A80'

const line = (d: string, w = 2.2) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const shape = (d: string, fill: string, w = 2.4) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
const fill = (d: string, color: string) => `<path d="${d}" fill="${color}"/>`
const oval = (cx: number, cy: number, rx: number, ry: number, color: string, stroke = '') =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${color}"${stroke ? ` stroke="${INK}" stroke-width="${stroke}"` : ''}/>`

const heartEye = (x: number, y: number) =>
  fill(
    `M${x} ${y + 4.4}c-2.6-1.9-4.8-3.6-4.4-6c.4-2.1 3.2-2.4 4.4-.4c1.2-2 4-1.7 4.4.4c.4 2.4-1.8 4.1-4.4 6z`,
    '#E8604F',
  )

/** 眼睛：左右对称，中心在 23.5 和 40.5 */
function eyes(kind: 'cat' | 'dog', mood: Mood): string {
  switch (mood) {
    case 'sleep':
      return line('M20.5 36 Q23.5 39 26.5 36 M37.5 36 Q40.5 39 43.5 36')
    case 'yum':
      return line('M20.5 37.4 Q23.5 33.4 26.5 37.4 M37.5 37.4 Q40.5 33.4 43.5 37.4')
    case 'love':
      return heartEye(23.5, 35.4) + heartEye(40.5, 35.4)
    case 'meh':
      return line('M21 36.4H26.4 M37.6 36.4H43')
    case 'sad':
      return (
        line('M20 34.6 L25.4 32.4 M44 34.6 L38.6 32.4', 2) +
        oval(23.6, 38, 2.1, 2.1, INK) +
        oval(40.4, 38, 2.1, 2.1, INK)
      )
    case 'wow':
      return (
        oval(23.5, 36, 2.9, 3.3, INK) +
        oval(40.5, 36, 2.9, 3.3, INK) +
        oval(24.5, 34.8, 1, 1, '#fff') +
        oval(41.5, 34.8, 1, 1, '#fff')
      )
    default:
      return kind === 'cat'
        ? line('M20.5 37 Q23.5 33.5 26.5 37 M37.5 37 Q40.5 33.5 43.5 37')
        : oval(24, 36, 2.3, 2.3, INK) + oval(40, 36, 2.3, 2.3, INK)
  }
}

/** 嘴：y 是鼻子下沿 */
function mouth(kind: 'cat' | 'dog', mood: Mood): string {
  const y = kind === 'cat' ? 44.4 : 45
  switch (mood) {
    case 'yum':
    case 'love':
      return `<path d="M28 ${y} Q32 ${y + 1.6} 36 ${y} Q35.4 ${y + 5.6} 32 ${y + 5.6} Q28.6 ${y + 5.6} 28 ${y}Z" fill="${TONGUE}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`
    case 'meh':
      return line(`M29 ${y + 1.6}H35`, 1.8)
    case 'sad':
      return line(`M28.6 ${y + 3} Q32 ${y - 0.4} 35.4 ${y + 3}`, 1.8)
    case 'wow':
      return oval(32, y + 2.4, 2.2, 2.6, TONGUE, '1.8')
    default:
      return line(`M28.5 ${y} Q30.3 ${y + 2.1} 32 ${y - 0.1} Q33.7 ${y + 2.1} 35.5 ${y}`, 1.8)
  }
}

export function headSvg(id: AvatarId, mood: Mood = 'happy'): string {
  const a = AVATARS[id] ?? AVATARS['cat-orange']
  if (a.kind === 'dog')
    return (
      shape('M13 32 L15 13 Q16.5 9.5 20 12 L29 21 Z', a.ear) +
      shape('M51 32 L49 13 Q47.5 9.5 44 12 L35 21 Z', a.ear) +
      oval(32, 38, 21, 17, a.fur, '2.4') +
      oval(32, 44, 10, 7, a.muzzle ?? '#FFFFFF') +
      eyes('dog', mood) +
      oval(32, 41.5, 2.8, 2, INK) +
      mouth('dog', mood) +
      oval(18.5, 43, 3.2, 2, BLUSH) +
      oval(45.5, 43, 3.2, 2, BLUSH)
    )
  return (
    shape('M14 31 L17 11 L29 21 Z', a.ear) +
    shape('M50 31 L47 11 L35 21 Z', a.ear) +
    oval(32, 38, 21, 17, a.fur, '2.4') +
    (a.cap ? fill('M14 34 Q16 22 32 21.5 Q48 22 50 34 Q42 29.5 32 31.5 Q22 29.5 14 34 Z', a.cap) : '') +
    (a.stripe
      ? `<path d="M28.5 23 L29.5 27.5 M32 22.5 L32 27.5 M35.5 23 L34.5 27.5" stroke="${a.stripe}" stroke-width="2" stroke-linecap="round" fill="none"/>`
      : '') +
    eyes('cat', mood) +
    `<path d="M30.4 40.5 L33.6 40.5 L32 42.6 Z" fill="${TONGUE}"/>` +
    mouth('cat', mood) +
    line('M5 39 L16 40.5 M5 44 L16 43 M59 39 L48 40.5 M59 44 L48 43', 1.4) +
    oval(19.5, 43.5, 3, 1.8, BLUSH) +
    oval(44.5, 43.5, 3, 1.8, BLUSH)
  )
}

/** 厨师帽：以 x=32 左右对称，帽檐贴着头顶的弧线，正正地戴着 */
export function hatSvg(): string {
  return (
    shape('M22.5 17 C14.5 17.5 12.5 6.5 20.5 4.8 C21 -4.6 43 -4.6 43.5 4.8 C51.5 6.5 49.5 17.5 41.5 17 Z', '#FFFFFF') +
    line('M27.4 13.4 V8.6 M32 13.4 V7.4 M36.6 13.4 V8.6', 1.5) +
    shape('M22 15.4 Q32 13.6 42 15.4 L42 24.6 Q32 21.6 22 24.6 Z', '#FFFFFF')
  )
}

/** 系着围裙的上半身，接在头下面（y 从 50 到 86），站在桌子后面用 */
export function bodySvg(id: AvatarId, apron: string): string {
  const a = AVATARS[id]
  const fur = a.kind === 'dog' && id === 'dog-shiba' ? '#F6CD94' : a.fur
  return (
    shape('M12 88 C11 66 19 52 32 52 C45 52 53 66 52 88 Z', fur) +
    shape('M20 88 C20 78 21 71 23.6 66.4 L40.4 66.4 C43 71 44 78 44 88 Z', apron) +
    line('M23.6 66.4 L27.4 55.4 M40.4 66.4 L36.6 55.4', 2.2) +
    `<path d="M32 81.6c-3.4-2.4-6-4.6-5.6-7.4c.4-2.6 4-3 5.6-.4c1.6-2.6 5.2-2.2 5.6.4c.4 2.8-2.2 5-5.6 7.4z" fill="#fff" fill-opacity=".9"/>`
  )
}

/** 搭在桌沿上的小爪子，中心在 (x, y) */
export function pawSvg(id: AvatarId, x: number, y: number): string {
  const a = AVATARS[id]
  const fur = id === 'dog-shiba' ? '#FCE3C0' : a.fur
  return (
    `<g transform="translate(${x} ${y})">` +
    shape('M-8 5 C-9.5 -6 -5 -8.5 0 -8.5 S9.5 -6 8 5 Q0 8.4 -8 5 Z', fur, 2.2) +
    line('M-2.8 1.6 V5.4 M2.8 1.6 V5.4', 1.6) +
    '</g>'
  )
}
