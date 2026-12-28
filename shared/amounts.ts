// 用量：从一行字里拆出「食材 + 用量」，以及按人数换算。用量一直存成原样的文字，「适量」「1 小把」都能写。

const NUM = String.raw`(?:\d+\s+\d\/\d+|\d+\s*[½¼¾⅓⅔⅛]|\d+\/\d+|\d+(?:\.\d+)?|[½¼¾⅓⅔⅛])`
const CN = '[一二两三四五六七八九十半几数]+'
const RANGE = String.raw`(?:${NUM}(?:\s*[-~～–—至到]\s*${NUM})?|${CN})`
const UNIT = [
  '千克|公斤|毫克|克|斤|两|磅|盎司|毫升|升',
  '大勺|小勺|汤匙|茶匙|汤勺|茶勺|勺子?|匙|量杯|小杯|大杯|杯|小碗|大碗|碗|盆|锅',
  '小把|大把|把|小撮|撮|小块|大块|块|小段|段|小包|包|袋|小盒|盒|罐|瓶|听|板|份',
  '个|只|条|根|颗|粒|瓣|片|节|张|枝|支|朵|棵|头|株|滴|串|枚|卷|球|圈|指|厘米|寸',
  String.raw`kg|mg|g|ml|l|lbs?|oz|cm|tbsps?|tsps?|tablespoons?|teaspoons?|cups?|cloves?|cans?|pounds?|ounces?|slices?|sticks?|bunch(?:es)?|pieces?|packs?|packages?|pinch(?:es)?|quarts?|pints?|inch(?:es)?`,
].join('|')
const VAGUE = '适量|少许|若干|一些|一点点?|一点儿|随意|按口味|几滴|to taste|as needed'
const QTY = String.raw`(?:约|大约|大概)?\s*${RANGE}\s*(?:${UNIT})(?![a-z])半?`

const tailRe = new RegExp(String.raw`^(.+?)[\s:：=…·—-]*((?:${QTY})(?:.{0,24})|(?:${VAGUE})(?:.{0,12}))$`, 'i')
const headRe = new RegExp(String.raw`^((?:${QTY})|(?:${VAGUE}))\s*(?:of\s+|的)?(.+)$`, 'i')
const bareRe = new RegExp(String.raw`^(.+?)[\s:：=…·-]+(${NUM}(?:\s*[-~～]\s*${NUM})?)$`)
const englishCountRe = new RegExp(String.raw`^(${NUM})\s+((?:large|medium|small|whole)\s+)?([a-z].*)$`, 'i')
const eachRe = new RegExp(String.raw`^(.+?)各\s*((?:${QTY})|(?:${VAGUE})|${NUM})$`)

export interface NamedAmount {
  name: string
  amount: string
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()
/** 行首的圆点、表情和「1.」去掉；1.5 这种小数不动 */
const clean = (line: string) =>
  tidy(
    line
      .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{20E3}\u{200D}]/gu, ' ')
      .replace(/^[\s•·●○◆◇■□▪▫★☆✓✔*\-–—>]+/u, '')
      .replace(/^\d{1,2}[.、)）]\s*(?=\D)/, '')
      .replace(/[，,。;；、\s]+$/, ''),
  )
/** 3个 → 3 个，读起来不挤 */
const space = (amount: string) =>
  tidy(amount.replace(/([\d½¼¾⅓⅔⅛])(?=[\u4e00-\u9fa5])/g, '$1 ').replace(/([\u4e00-\u9fa5])(?=\d)/g, '$1 '))

export function splitAmount(raw: string): NamedAmount {
  const line = clean(raw)
  const tail = line.match(tailRe)
  // 「1.5 杯大米」别从小数点中间断开
  if (tail && !/\d\.?$/.test(tail[1])) {
    const name = tidy(tail[1].replace(/[（(]$/, ''))
    if (name) return { name, amount: space(tail[2]) }
  }
  const head = line.match(headRe)
  if (head) return { name: tidy(head[2]), amount: space(head[1]) }
  const english = line.match(englishCountRe)
  if (english) return { name: tidy(english[3]), amount: tidy(`${english[1]} ${english[2] ?? ''}`) }
  const bare = line.match(bareRe)
  if (bare) return { name: tidy(bare[1]), amount: bare[2] }
  return { name: line, amount: '' }
}

/** 一行里写了好几样：顿号总是分开；逗号和空格只在每段都带用量时才分，免得把「3 个，打散」拆坏 */
export function splitIngredients(raw: string): NamedAmount[] {
  const line = clean(raw)
  if (!line) return []
  const each = line.match(eachRe)
  if (each) {
    const names = each[1].split(/[、，,和\s]+/).filter(Boolean)
    if (names.length > 1) return names.map((name) => ({ name, amount: space(each[2]) }))
  }
  const parts = splitOutside(line, /[、；;]/)
  if (parts.length > 1) return parts.flatMap(splitIngredients)
  for (const by of [/[，,]/, /\s+/]) {
    const pieces = by.source === '\\s+' ? byAmounts(line) : splitOutside(line, by)
    if (pieces.length > 1) {
      const items = pieces.map(splitAmount)
      if (items.every((i) => i.amount && i.name)) return items
    }
  }
  const item = splitAmount(line)
  return item.name ? [item] : []
}

/** 括号里的标点不算分隔 */
function splitOutside(text: string, by: RegExp): string[] {
  const parts = ['']
  let depth = 0
  for (const ch of text) {
    if ('（(【['.includes(ch)) depth++
    else if ('）)】]'.includes(ch)) depth = Math.max(0, depth - 1)
    if (!depth && by.test(ch)) parts.push('')
    else parts[parts.length - 1] += ch
  }
  return parts.map((p) => p.trim()).filter(Boolean)
}

/** 「番茄2个 鸡蛋 3 个 盐少许」按用量断开 */
function byAmounts(line: string): string[] {
  const re = new RegExp(String.raw`\s*([^\d\s][^\d]*?\s*(?:(?:${QTY})|(?:${VAGUE})))(?=\s|$)`, 'giy')
  const pieces: string[] = []
  let end = 0
  for (const m of line.matchAll(re)) {
    pieces.push(m[1])
    end = m.index + m[0].length
  }
  return pieces.length > 1 && !line.slice(end).trim() ? pieces : [line]
}

const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
const DIGITS = '零一二三四五六七八九'

/** 十五 → 15，两 → 2，半 → 0.5；「两三个」这种约数取前一个 */
export function chineseNumber(text: string): number | null {
  if (text === '半') return 0.5
  const s = text.replace(/两/g, '二')
  if (s.includes('十')) {
    const [tens, ones] = s.split('十')
    const t = tens ? DIGITS.indexOf(tens) : 1
    const o = ones ? DIGITS.indexOf(ones[0]) : 0
    return t < 0 || o < 0 ? null : t * 10 + o
  }
  const n = DIGITS.indexOf(s[0])
  return n > 0 ? n : null
}

export function parseNumber(text: string): number | null {
  const s = text.trim()
  const mixed = s.match(/^(\d+)\s+(\d)\/(\d+)$/)
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])
  const fraction = s.match(/^(\d+)\/(\d+)$/)
  if (fraction) return Number(fraction[2]) ? Number(fraction[1]) / Number(fraction[2]) : null
  const glyph = s.match(/^(\d*)\s*([½¼¾⅓⅔⅛])$/)
  if (glyph) return Number(glyph[1] || 0) + FRACTIONS[glyph[2]]
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s)
  return chineseNumber(s)
}

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)))

function show(value: number, unit: string): string {
  if (/^(克|毫升|毫克|g|ml|mg)$/i.test(unit))
    return String(value >= 50 ? Math.round(value / 5) * 5 : Math.max(1, Math.round(value)))
  if (/^(千克|公斤|斤|磅|升|盎司|kg|l|lbs?|oz|pounds?|ounces?)$/i.test(unit)) return trim(value, value < 1 ? 2 : 1)
  const whole = Math.floor(value + 0.04)
  const rest = value - whole
  if (Math.abs(rest) <= 0.05) return String(whole)
  const near = Object.entries(FRACTIONS).find(([glyph, n]) => glyph !== '⅛' && Math.abs(n - rest) <= 0.05)
  if (near) return `${whole || ''}${near[0]}`
  return trim(value, 1)
}

const scaleRe = new RegExp(
  String.raw`(${NUM}|${CN})(?:(\s*[-~～–—至到]\s*)(${NUM}))?(\s*)((?:${UNIT})(?![a-z]))?(半)?`,
  'gi',
)

/** 按人数换算。只动开头的量，以及括号、斜杠里的另一种写法；「切 3 段」不动 */
export function scaleAmount(amount: string, factor: number): string {
  if (!amount || !Number.isFinite(factor) || factor <= 0 || Math.abs(factor - 1) < 0.001) return amount
  let seen = false
  return amount.replace(
    scaleRe,
    (
      all,
      a: string,
      dash: string | undefined,
      b: string | undefined,
      gap: string,
      unit: string | undefined,
      half: string | undefined,
      at: number,
    ) => {
      const before = amount.slice(0, at)
      const again = /[（(/≈约或+＋]\s*$/.test(before)
      if (seen && !again) return all
      if (!seen && before.trim() && !/^(约|大约|大概)\s*$/.test(before) && !again) return all
      const first = parseNumber(a)
      // 「几片」「一点」没有准数；中文数字后面没有单位的（一些、十三香）也不动
      if (first === null || (!unit && !/\d|[½¼¾⅓⅔⅛]/.test(a))) return all
      seen = true
      const u = unit ?? ''
      const from = (first + (half ? 0.5 : 0)) * factor
      const second = b ? parseNumber(b) : null
      const text = second === null ? show(from, u) : `${show(from, u)}${dash!.trim()}${show(second * factor, u)}`
      return `${text}${unit ? gap || (/[a-z]/i.test(unit) ? '' : ' ') : gap}${u}`
    },
  )
}

/** 换算成磅，方便在美国超市买：500 克 → 1.1 磅 */
export function inPounds(amount: string): string | null {
  const m = amount.match(/^\s*(?:约|大约)?\s*(\d+(?:\.\d+)?)\s*(千克|公斤|斤|克|kg|g)(?![a-z])/i)
  if (!m) return null
  const grams = Number(m[1]) * (/^(千克|公斤|kg)$/i.test(m[2]) ? 1000 : m[2] === '斤' ? 500 : 1)
  return grams >= 200 ? `${trim(grams / 453.6, 1)} 磅` : null
}

/** 几道菜都要用的东西，把量加起来：2 个 + 3 个 → 5 个；单位不同的并列写 */
export function sumAmounts(amounts: string[]): string {
  const totals = new Map<string, number>()
  const rest: string[] = []
  const simple = new RegExp(String.raw`^\s*(${NUM}|${CN})\s*((?:${UNIT})(?![a-z]))?(半)?\s*$`, 'i')
  for (const amount of amounts) {
    const m = amount.match(simple)
    const n = m && parseNumber(m[1])
    if (!m || n === null || n === undefined) {
      if (amount.trim()) rest.push(amount.trim())
      continue
    }
    const unit = m[2] ?? ''
    totals.set(unit, (totals.get(unit) ?? 0) + n + (m[3] ? 0.5 : 0))
  }
  const counted = [...totals].map(([unit, n]) => [show(n, unit), unit].filter(Boolean).join(' '))
  // 已经有准数时，「适量」「少许」就不用再写了
  const notes = [...new Set(rest)].filter((r) => !counted.length || !/^(适量|少许|一些|若干)$/.test(r))
  return [...counted, ...notes].join(' + ')
}
