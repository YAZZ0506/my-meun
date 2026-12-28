// 把一大段菜谱文字（粘贴的文案、截图认出来的字）拆成食材、步骤和小贴士。
// 拆错了可以改，但不能丢字：没把握归类的话放在 intro 里给人看。
import { chineseNumber, splitIngredients } from './amounts.ts'

export interface ParsedIngredient {
  name: string
  amount: string
  group: string
}
export interface ParsedRecipe {
  title: string
  servings: number
  minutes: number
  ingredients: ParsedIngredient[]
  steps: string[]
  tips: string
  tags: string[]
  /** 没认出属于哪部分的话 */
  intro: string
}

const INGREDIENT_HEAD = '所需食材|准备食材|食材清单|食材准备|食材|用料|材料|原料|配料表|配料|准备材料|ingredients?'
/** 这些词既是标题，也是食材的分组名 */
const GROUP_HEAD =
  '主料|辅料|调味料|调料|腌料|腌制料|腌肉料|酱汁|料汁|调料汁|碗汁|酱料|蘸料|配菜|汤底|底料|面团|馅料|卤料|香料|浇头|奶油霜|装饰'
const STEP_HEAD =
  '制作步骤|制作方法|制作过程|烹饪步骤|做法步骤|详细步骤|具体做法|具体步骤|做法|步骤|教程|过程|directions?|instructions?|methods?|steps?|preparation'
const TIP_HEAD = '小贴士|温馨提示|贴士|小窍门|注意事项|注意|备注|tips?|notes?'
const headRe = new RegExp(
  String.raw`^(?:(${INGREDIENT_HEAD})|(${GROUP_HEAD})|(${STEP_HEAD})|(${TIP_HEAD}))(?:\s*[（(][^）)]{0,16}[）)])?\s*(?:[:：]+|[】」》\]]+|$)\s*[:：]?\s*(.*)$`,
  'i',
)

const NUMBERED =
  /^(?:第\s*([一二三四五六七八九十\d]+)\s*步|步骤\s*([一二三四五六七八九十\d]+)|step\s*(\d+)|[（(]?(\d{1,2})\s*[)）.、:：](?!\d)|([①-⑳])|(\d)\u{FE0F}?\u{20E3})\s*[.、:：)）-]?\s*/iu
const LOOSE_NUMBER =
  /^(\d{1,2})\s+(?!分|小时|秒|个|只|根|片|勺|克|块|颗|瓣|大勺|小勺|杯|碗|人|成|度|次)(?=[\u4e00-\u9fa5])/

const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu
/** 去掉表情、行首圆点和分隔线；括号留着，那是正文 */
const bare = (line: string) =>
  line
    .replace(/(\d)\u{FE0F}?\u{20E3}/gu, '$1.')
    .replace(EMOJI, ' ')
    .replace(/^[\s•·●○◆◇■□▪▫★☆✓✔*\-–—=~#>|]+/u, '')
    .replace(/[\s\-–—=~*]+$/, '')
    .trim()
/** 看这一行是不是小标题，【食材】和「食材：」都算 */
const headOf = (line: string) => line.replace(/^[【「《[\s]+/, '').match(headRe)
const unwrap = (line: string) => line.replace(/[【】「」《》]/g, ' ')

/** 「1.洗菜 2.切菜 3.下锅」写在一行里的，按编号断开 */
function breakInline(line: string): string[] {
  const marks = [...line.matchAll(/(?:^|[\s。；;，,])(\d{1,2})[.、)）](?!\d)|([①-⑳])/g)]
  const order = marks.map((m) => (m[1] ? Number(m[1]) : m[2].charCodeAt(0) - 0x245f))
  if (marks.length < 2 || order.some((n, i) => n !== order[0] + i)) return [line]
  const at = marks.map((m) => m.index + (/^[\s。；;，,]/.test(m[0]) ? 1 : 0))
  return [line.slice(0, at[0]), ...at.map((start, i) => line.slice(start, at[i + 1]))]
    .map((s) => s.trim())
    .filter(Boolean)
}

/** 步骤文字 → 一步一条 */
export function splitSteps(text: string, wrapped = false): string[] {
  const lines = text
    .split(/\r?\n/)
    .map(bare)
    .filter((line) => line && !(headOf(line)?.[3] && !headOf(line)?.[5]))
    .flatMap(breakInline)
  const widest = Math.max(0, ...lines.map((l) => l.length))
  const numbered = lines.some((l) => NUMBERED.test(l))
  const steps: string[] = []
  let last = ''
  for (const line of lines) {
    const loose = !numbered && line.match(LOOSE_NUMBER)
    const isNumbered = NUMBERED.test(line) || (loose && Number(loose[1]) === steps.length + 1)
    const body = line
      .replace(NUMBERED, '')
      .replace(isNumbered && loose ? LOOSE_NUMBER : /^$/, '')
      .trim()
    // 有编号时，没编号的行是上一步的续行；截图里认出来的字会在句子中间断行
    const broken = /[，、,]$/.test(last) || (wrapped && last.length >= widest * 0.7 && !/[。！？.!?；;]$/.test(last))
    if (steps.length && !isNumbered && (numbered || broken)) {
      const prev = steps[steps.length - 1]
      const joint = !prev || broken || /[\u4e00-\u9fa5，、]$/.test(prev) ? '' : ' '
      steps[steps.length - 1] = prev + (numbered && !broken && !wrapped ? '\n' : joint) + body
    } else if (body || isNumbered) steps.push(body)
    last = body
  }
  const filled = steps.map((s) => s.trim()).filter(Boolean)
  if (filled.length !== 1 || filled[0].length <= 40) return filled
  // 整段没分行：按句号断开，太短的一句并到前一步
  const sentences = filled[0].match(/[^。！!]+[。！!]?/g) ?? filled
  return sentences.reduce<string[]>((out, s) => {
    const t = s.trim()
    if (!t) return out
    if (out.length && (t.length < 8 || out[out.length - 1].length < 8)) out[out.length - 1] += t
    else out.push(t)
    return out
  }, [])
}

/** 食材文字 → 一样一条，「调料：」这种小标题变成分组 */
export function parseIngredients(text: string): ParsedIngredient[] {
  let group = ''
  return text.split(/\r?\n/).flatMap((raw) => {
    const line = bare(raw)
    if (!line) return []
    const head = headOf(line)
    let body = line
    if (head && (head[1] || head[2])) {
      group = head[2] ?? ''
      body = head[5]
    }
    return splitIngredients(unwrap(body)).map((item) => ({ ...item, group }))
  })
}

const number = (s: string) => (/^\d+$/.test(s) ? Number(s) : chineseNumber(s))

function findServings(text: string): number {
  const m =
    text.match(/(\d{1,2}|[一二两三四五六七八九十])(?:\s*[-~～到至]\s*\d{1,2})?\s*(?:人份|人食|个人的?量|servings?)/i) ??
    text.match(/(?:serves|servings?|yield)[:：]?\s*(\d{1,2})/i)
  const n = m ? number(m[1]) : null
  return n && n >= 1 && n <= 20 ? n : 0
}

function findMinutes(text: string): number {
  const m = text.match(/(?:总?用?耗?需?时[间长]?|total(?: time)?)\s*[:：约]*\s*(\d{1,3})\s*(分钟|分|min|小时|h)/i)
  if (!m) return 0
  return Number(m[1]) * (/小时|h/i.test(m[2]) ? 60 : 1)
}

/** 分享文案里和菜谱无关的话 */
const NOISE =
  /复制(?:这段|本条|此)?(?:内容|信息|链接)?|打开【?(?:小红书|抖音)|看看【|查看精彩内容|发布了一篇小红书笔记|快来看|关注我|点赞收藏|一键三连/

export function parseRecipeText(text: string, { wrapped = false } = {}): ParsedRecipe {
  const source = text.replace(/\[话题\]#?/g, ' ')
  const topic = /#[^\S\n]?([\p{L}\p{N}_]{2,20})/gu
  const tags = [...source.matchAll(topic)].map((m) => m[1])
  const plain = source.replace(/https?:\/\/[^\s，。]+/g, ' ').replace(topic, ' ')
  const title =
    plain
      .match(/【([^】\n]{2,60})】/)?.[1]
      .split(/\s*[|｜]\s*|\s+-\s+/)[0]
      .trim() ?? ''

  type Section = 'none' | 'ingredients' | 'steps' | 'tips'
  let section: Section = 'none'
  let group = ''
  let hasHeads = false
  const ingredients: ParsedIngredient[] = []
  const steps: string[] = []
  const tips: string[] = []
  const intro: string[] = []

  for (const raw of plain.split(/\r?\n/)) {
    if (NOISE.test(raw)) continue
    const line = bare(raw)
    if (!line || !/[\p{L}\p{N}]/u.test(line)) continue
    const head = headOf(line)
    let body = line
    let keep = raw
    if (head) {
      hasHeads = true
      if (head[1] || head[2]) {
        // 「调料」写在做法后面时多半是在说步骤，但带冒号的就是分组
        section = 'ingredients'
        group = head[2] ?? ''
      } else section = head[3] ? 'steps' : 'tips'
      body = keep = head[5]
      if (!body) continue
    }
    if (section === 'ingredients') {
      // 没写「做法」标题、直接从 1. 开始的
      if (!head && NUMBERED.test(line) && splitIngredients(line).every((i) => !i.amount)) section = 'steps'
      else {
        ingredients.push(...splitIngredients(unwrap(body)).map((item) => ({ ...item, group })))
        continue
      }
    }
    if (section === 'steps') steps.push(keep)
    else if (section === 'tips') tips.push(body.replace(NUMBERED, ''))
    else if (NUMBERED.test(line) && line.length > 6) {
      steps.push(keep)
      section = 'steps'
    } else intro.push(line)
  }

  // 整段都没有小标题：短的、带用量的行当食材，其余当步骤
  if (!hasHeads) {
    const rest: string[] = []
    for (const line of intro.splice(0)) {
      const items = line.length <= 40 ? splitIngredients(line) : []
      if (items.length && items.every((i) => i.amount && i.name.length <= 10))
        ingredients.push(...items.map((i) => ({ ...i, group: '' })))
      else rest.push(line)
    }
    // 第一行短、没有标点的，多半是菜名
    if (
      rest.length &&
      (ingredients.length || steps.length || rest.length > 1) &&
      rest[0].length <= 16 &&
      !/[，。,.；;]/.test(rest[0])
    )
      intro.push(rest.shift()!)
    if (!steps.length && (ingredients.length || rest.length > 1)) steps.push(...rest)
    else intro.push(...rest)
  }

  const guess = intro.find((l) => l.length <= 20 && !/[，。！!？?,：:]/.test(l)) ?? ''
  const name = title && !NOISE.test(title) && !title.includes('的作品') ? title : guess
  return {
    title: name.replace(/的?(?:家常)?(?:做法|教程)$/, '').slice(0, 80),
    servings: findServings(plain),
    minutes: findMinutes(plain),
    ingredients: ingredients.filter((i) => i.name),
    steps: splitSteps(steps.join('\n'), wrapped),
    tips: tips.join('\n'),
    tags: [...new Set(tags)],
    intro: intro.filter((l) => l !== name && l !== title && !l.includes('】')).join('\n'),
  }
}
