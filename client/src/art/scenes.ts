// 场景插画：两只站在桌子后面，帽子正、左右对称；用的是两个人自己选的形象。
import { ICONS, INK, type IconKey } from './icons.ts'
import { type AvatarId, bodySvg, hatSvg, headSvg, type Mood, pawSvg } from './mascot.ts'

const S = 2.7

const shape = (d: string, fill: string, w = S) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`
const line = (d: string, w = S, color = INK) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`

/** 把 48 格的图标摆进场景里，线条粗细跟着场景走 */
export function put(key: IconKey, x: number, y: number, size: number, stroke = 2.3): string {
  const k = size / 48
  return `<g transform="translate(${x} ${y}) scale(${k})" stroke="${INK}" stroke-width="${stroke / k}" stroke-linecap="round" stroke-linejoin="round">${ICONS[key]}</g>`
}

export const heart = (x: number, y: number, k = 1, fill = '#F0795E', stroke = true) =>
  `<path transform="translate(${x} ${y}) scale(${k})" d="M0 7C-6-2 -11-2.6-11-8.4C-11-13.4-3.6-14.4 0-8.6C3.6-14.4 11-13.4 11-8.4C11-2.6 6-2 0 7Z" fill="${fill}"${stroke ? ` stroke="${INK}" stroke-width="${2.4 / k}" stroke-linejoin="round"` : ''}/>`

export const steam = (x: number, y: number, k = 1) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${line('M0 0c-5-5 5-8 0-15M0 0', 2.6 / k)}</g>`

const sparkle = (x: number, y: number, k = 1) =>
  `<path transform="translate(${x} ${y}) scale(${k})" d="M0-9C1-2 2-1 9 0C2 1 1 2 0 9C-1 2-2 1-9 0C-2-1-1-2 0-9Z" fill="#F2B66D"/>`

/** 格子桌布：id 要在同一个页面里不重复 */
export const gingham = (id: string, color = '#F0795E', base = '#FFFDF8', size = 16) =>
  `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><rect width="${size}" height="${size}" fill="${base}"/><path d="M0 0H${size / 2}V${size}H0Z" fill="${color}" fill-opacity=".28"/><path d="M0 0H${size}V${size / 2}H0Z" fill="${color}" fill-opacity=".28"/></pattern>`

const mascot = (id: AvatarId, x: number, y: number, k: number, mood: Mood, hat: boolean, apron: string | null) =>
  `<g transform="translate(${x} ${y}) scale(${k})">${bodySvg(id, apron ?? '#FFFFFF')}${headSvg(id, mood)}${hat ? hatSvg() : ''}</g>`

/** 桌面 + 垂下来的桌布，桌沿在 y */
const table = (y: number, cloth: string) =>
  shape(
    `M26 ${y + 9}H214V${y + 34}C206 ${y + 42} 198 ${y + 42} 190.5 ${y + 35}C183 ${y + 42} 175 ${y + 42} 167 ${y + 35}C159 ${y + 42} 151 ${y + 42} 143.5 ${y + 35}C136 ${y + 42} 128 ${y + 42} 120 ${y + 35}C112 ${y + 42} 104 ${y + 42} 96.5 ${y + 35}C89 ${y + 42} 81 ${y + 42} 73 ${y + 35}C65 ${y + 42} 57 ${y + 42} 49.5 ${y + 35}C42 ${y + 42} 34 ${y + 42} 26 ${y + 34}Z`,
    `url(#${cloth})`,
  ) + `<rect x="10" y="${y}" width="220" height="13" rx="6.5" fill="#F3C98F" stroke="${INK}" stroke-width="${S}"/>`

const bigPot = (y: number) =>
  put('broccoli', 88, y - 31, 30) +
  put('carrot', 125, y - 32, 28) +
  put('egg', 106, y - 32, 28) +
  line(`M85 ${y - 14}C77 ${y - 17} 75 ${y - 8} 83 ${y - 5}M155 ${y - 14}C163 ${y - 17} 165 ${y - 8} 157 ${y - 5}`, 4) +
  shape(
    `M86 ${y - 12}H154V${y + 7}C154 ${y + 17} 147 ${y + 21} 138 ${y + 21}H102C93 ${y + 21} 86 ${y + 17} 86 ${y + 7}Z`,
    '#F0795E',
  ) +
  `<rect x="81" y="${y - 18}" width="78" height="9" rx="4.5" fill="#F79A80" stroke="${INK}" stroke-width="${S}"/>` +
  `<path d="M93 ${y - 2}V${y + 8}" stroke="#fff" stroke-opacity=".8" stroke-width="3" stroke-linecap="round"/>` +
  heart(120, y + 7, 0.72, '#FFF6E4', false)

export interface Duo {
  left: AvatarId
  right: AvatarId
}
export const DEFAULT_DUO: Duo = { left: 'cat-orange', right: 'dog-shiba' }

const frame = (body: string, w = 240, h = 184, label = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none"${label ? ` role="img" aria-label="${label}"` : ' aria-hidden="true"'}>${body}</svg>`

const backdrop = (color = '#FFE8B8') => `<path d="M22 136C8 66 58 16 120 16S232 66 218 136Z" fill="${color}"/>`

/** 登录页、空菜谱：两位小厨师守着一口锅 */
export function kitchenScene(duo: Duo = DEFAULT_DUO, uid = 'k'): string {
  const y = 134
  return frame(
    `<defs>${gingham(`${uid}-cloth`)}</defs>` +
      backdrop() +
      sparkle(92, 40) +
      sparkle(149, 36, 0.8) +
      sparkle(106, 27, 0.55) +
      mascot(duo.left, 17, 46, 1.17, 'happy', true, '#F0795E') +
      mascot(duo.right, 148, 46, 1.17, 'happy', true, '#8DC08B') +
      heart(120, 66, 0.95) +
      steam(108, 95, 0.9) +
      steam(120, 91, 0.9) +
      steam(132, 95, 0.9) +
      table(y, `${uid}-cloth`) +
      bigPot(y - 4) +
      put('tomato', 14, y - 19, 24) +
      put('garlic', 202, y - 19, 24) +
      pawSvg(duo.left, 45, y - 1) +
      pawSvg(duo.left, 66, y - 1) +
      pawSvg(duo.right, 174, y - 1) +
      pawSvg(duo.right, 195, y - 1),
    240,
    180,
    '戴着厨师帽的小猫和小狗守着一口锅',
  )
}

/** 空餐桌：摆好了碗筷等着开饭 */
export function tableScene(duo: Duo = DEFAULT_DUO, uid = 't'): string {
  const y = 134
  return frame(
    `<defs>${gingham(`${uid}-cloth`, '#8DC08B')}</defs>` +
      backdrop('#E3F0DC') +
      mascot(duo.left, 17, 46, 1.17, 'yum', false, '#F0795E') +
      mascot(duo.right, 148, 46, 1.17, 'yum', false, '#F6A55F') +
      steam(112, 88) +
      steam(129, 88) +
      table(y, `${uid}-cloth`) +
      shape(`M84 ${y + 1}C84 ${y - 10} 156 ${y - 10} 156 ${y + 1}C156 ${y + 10} 84 ${y + 10} 84 ${y + 1}Z`, '#FFFFFF') +
      put('fish', 97, y - 33, 46) +
      put('rice', 27, y - 21, 26) +
      put('rice', 187, y - 21, 26) +
      put('tea', 62, y - 17, 21) +
      put('soup', 158, y - 19, 23) +
      heart(120, 46, 0.8),
    240,
    180,
    '小猫和小狗坐在餐桌边等着开饭',
  )
}

/** 空菜谱：一起翻一本菜谱 */
export function bookScene(duo: Duo = DEFAULT_DUO, uid = 'b'): string {
  const y = 134
  return frame(
    `<defs>${gingham(`${uid}-cloth`, '#F6A55F')}</defs>` +
      backdrop('#FBE3DA') +
      mascot(duo.left, 22, 42, 1.17, 'happy', true, '#F0795E') +
      mascot(duo.right, 143, 42, 1.17, 'happy', true, '#8DC08B') +
      table(y, `${uid}-cloth`) +
      shape(
        `M120 ${y - 34}C108 ${y - 43} 82 ${y - 43} 70 ${y - 37}V${y + 3}C82 ${y - 3} 108 ${y - 3} 120 ${y + 6}C132 ${y - 3} 158 ${y - 3} 170 ${y + 3}V${y - 37}C158 ${y - 43} 132 ${y - 43} 120 ${y - 34}Z`,
        '#FFFFFF',
      ) +
      line(`M120 ${y - 34}V${y + 6}`, 2.4) +
      put('friedegg', 80, y - 35, 29, 2) +
      line(
        `M130 ${y - 28}C138 ${y - 32} 150 ${y - 33} 160 ${y - 31}M130 ${y - 19}C138 ${y - 23} 150 ${y - 24} 160 ${y - 22}M130 ${y - 10}C136 ${y - 13} 144 ${y - 15} 151 ${y - 14}`,
        2.2,
        '#C9B8AA',
      ) +
      pawSvg(duo.left, 66, y - 1) +
      pawSvg(duo.right, 174, y - 1) +
      put('scallion', 20, y - 22, 26) +
      put('pepper', 196, y - 23, 24) +
      heart(120, 52, 0.8),
    240,
    180,
    '小猫和小狗一起看菜谱',
  )
}

/** 空买菜清单：满满一篮子菜 */
export function basketScene(duo: Duo = DEFAULT_DUO, uid = 's'): string {
  const y = 134
  return frame(
    `<defs>${gingham(`${uid}-cloth`, '#8FB4D0')}</defs>` +
      backdrop('#DFECF5') +
      mascot(duo.left, 17, 46, 1.17, 'happy', false, '#F0795E') +
      mascot(duo.right, 148, 46, 1.17, 'happy', false, '#8DC08B') +
      table(y, `${uid}-cloth`) +
      line(`M88 ${y - 28}C88 ${y - 74} 152 ${y - 74} 152 ${y - 28}`, 4) +
      put('leafy', 88, y - 56, 34) +
      put('corn', 107, y - 60, 34) +
      put('carrot', 122, y - 56, 34) +
      put('bread', 112, y - 48, 30) +
      shape(
        `M82 ${y - 27}H158L152 ${y + 4}C151.4 ${y + 7} 150 ${y + 8} 147 ${y + 8}H93C90 ${y + 8} 88.6 ${y + 7} 88 ${y + 4}Z`,
        '#EFCB98',
      ) +
      line(`M103 ${y - 26}L106 ${y + 7}M137 ${y - 26}L134 ${y + 7}M85 ${y - 12}H155`, 2, '#B98A4A') +
      `<rect x="78" y="${y - 33}" width="84" height="10" rx="4" fill="#F0795E" stroke="${INK}" stroke-width="${S}"/>` +
      put('milk', 24, y - 25, 27) +
      put('egg', 190, y - 21, 24) +
      pawSvg(duo.left, 66, y - 1) +
      pawSvg(duo.right, 174, y - 1),
    240,
    180,
    '小猫和小狗带着一篮子菜',
  )
}

/** 空菜单：一块写着今日菜单的小黑板 */
export function menuScene(duo: Duo = DEFAULT_DUO, uid = 'm'): string {
  const y = 134
  return frame(
    `<defs>${gingham(`${uid}-cloth`, '#F0795E')}</defs>` +
      backdrop('#FFE8B8') +
      mascot(duo.left, 17, 46, 1.17, 'happy', true, '#F0795E') +
      mascot(duo.right, 148, 46, 1.17, 'yum', false, '#8DC08B') +
      table(y, `${uid}-cloth`) +
      line(`M92 ${y + 4}L98 ${y - 8}M148 ${y + 4}L142 ${y - 8}`, 4) +
      `<rect x="85" y="${y - 66}" width="70" height="64" rx="7" fill="#C58B5B" stroke="${INK}" stroke-width="${S}"/>` +
      `<rect x="91" y="${y - 60}" width="58" height="52" rx="3" fill="#5B6F62" stroke="${INK}" stroke-width="2"/>` +
      line(`M108 ${y - 50}H132M99 ${y - 38}H124M99 ${y - 28}H119M99 ${y - 18}H126`, 2.4, '#FFF6E4') +
      `<circle cx="138" cy="${y - 38}" r="2.4" fill="#FFD06B"/><circle cx="138" cy="${y - 28}" r="2.4" fill="#F0795E"/><circle cx="138" cy="${y - 18}" r="2.4" fill="#8DC08B"/>` +
      pawSvg(duo.left, 45, y - 1) +
      pawSvg(duo.left, 66, y - 1) +
      pawSvg(duo.right, 174, y - 1) +
      pawSvg(duo.right, 195, y - 1),
    240,
    180,
    '小猫和小狗中间立着今日菜单',
  )
}

/** 今天吃什么：中间盖着一盘，不知道是什么。`.lid` 由页面加晃动的动画 */
export function drawScene(duo: Duo = DEFAULT_DUO, mood: Mood = 'happy', uid = 'd'): string {
  const y = 134
  return frame(
    `<defs>${gingham(`${uid}-cloth`, '#F6A55F')}</defs>` +
      backdrop() +
      sparkle(98, 44, 0.8) +
      sparkle(143, 38) +
      sparkle(121, 26, 0.55) +
      mascot(duo.left, 12, 46, 1.17, mood, true, '#F0795E') +
      mascot(duo.right, 153, 46, 1.17, mood, true, '#8DC08B') +
      table(y, `${uid}-cloth`) +
      '<g class="lid" style="transform-origin:120px 130px">' +
      shape(`M82 ${y - 5}C82 ${y - 42} 98 ${y - 57} 120 ${y - 57}S158 ${y - 42} 158 ${y - 5}Z`, '#D3DBE1') +
      `<circle cx="120" cy="${y - 62}" r="5.4" fill="#FFD06B" stroke="${INK}" stroke-width="${S}"/>` +
      `<path d="M93 ${y - 16}C94 ${y - 32} 101 ${y - 42} 111 ${y - 46}" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="4" stroke-linecap="round"/>` +
      '</g>' +
      shape(
        `M71 ${y - 6}H169C169 ${y + 2} 162 ${y + 6} 155 ${y + 6}H85C78 ${y + 6} 71 ${y + 2} 71 ${y - 6}Z`,
        '#FFFFFF',
      ) +
      pawSvg(duo.left, 40, y - 1) +
      pawSvg(duo.left, 60, y - 1) +
      pawSvg(duo.right, 180, y - 1) +
      pawSvg(duo.right, 200, y - 1),
    240,
    180,
  )
}

/** 扒着桌沿往外看的两只，桌沿在 y=66；桌布由页面自己铺 */
export function peekScene(duo: Duo = DEFAULT_DUO, mood: Mood = 'happy', hat = true): string {
  return frame(
    `<clipPath id="peek"><path d="M0-20H140V66H0Z"/></clipPath><g clip-path="url(#peek)"><g transform="translate(1 14)">${headSvg(duo.left, mood)}${hat ? hatSvg() : ''}</g><g transform="translate(70 14)">${headSvg(duo.right, mood)}${hat ? hatSvg() : ''}</g></g>` +
      [18, 48].map((x) => pawSvg(duo.left, x, 66)).join('') +
      [87, 117].map((x) => pawSvg(duo.right, x, 66)).join(''),
    136,
    76,
  )
}

/** App 图标：两位小厨师扒着桌沿往外看 */
export function appIcon({ rounded, pad }: { rounded: boolean; pad: number }): string {
  const s = 1 - pad * 2
  const k = 1.3
  const inner =
    `<g transform="translate(-6 28) scale(${k})">${headSvg('cat-orange')}${hatSvg()}</g>` +
    `<g transform="translate(50.8 28) scale(${k})">${headSvg('dog-shiba')}${hatSvg()}</g>` +
    `<path d="M-30 98H158V170H-30Z" fill="url(#icon-cloth)" stroke="${INK}" stroke-width="3"/>` +
    [16, 54].map((x) => `<g transform="translate(${x} 98) scale(1.12)">${pawSvg('cat-orange', 0, 0)}</g>`).join('') +
    [74, 112].map((x) => `<g transform="translate(${x} 98) scale(1.12)">${pawSvg('dog-shiba', 0, 0)}</g>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><defs>${gingham('icon-cloth', '#F0795E', '#FFFDF8', 20)}<clipPath id="icon-round"><rect width="128" height="128" rx="28"/></clipPath></defs><g${rounded ? ' clip-path="url(#icon-round)"' : ''}><rect width="128" height="128" fill="#FFD98A"/><g transform="translate(${64 - 64 * s} ${64 - 64 * s}) scale(${s})">${inner}</g></g></svg>`
}
