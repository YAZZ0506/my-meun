// 做法是从哪儿来的。只认平台自己的网页链接，不跟随短链，也不在 Mac 上请求第三方内容。
export const PLATFORMS = {
  home: { label: '自家做法', short: '家' },
  red: { label: '小红书', short: '红' },
  douyin: { label: '抖音', short: '抖' },
  xiachufang: { label: '下厨房', short: '厨' },
  bilibili: { label: 'B 站', short: 'B' },
  youtube: { label: 'YouTube', short: 'YT' },
  tiktok: { label: 'TikTok', short: 'TT' },
  instagram: { label: 'Instagram', short: 'IG' },
  web: { label: '网页', short: '网' },
} as const
export type Platform = keyof typeof PLATFORMS
export const PLATFORM_KEYS = Object.keys(PLATFORMS) as [Platform, ...Platform[]]

const SITES: [Platform, string[]][] = [
  ['red', ['xiaohongshu.com', 'xhslink.com', 'rednote.com']],
  ['douyin', ['douyin.com', 'iesdouyin.com']],
  ['xiachufang', ['xiachufang.com']],
  ['bilibili', ['bilibili.com', 'b23.tv']],
  ['youtube', ['youtube.com', 'youtu.be']],
  ['tiktok', ['tiktok.com']],
  ['instagram', ['instagram.com']],
]

/** 不是网页链接返回 null；认不出是哪家的算「网页」 */
export function platformFor(url: string): Exclude<Platform, 'home'> | null {
  if (!/^https?:\/\/[^\s\\]+$/i.test(url)) return null
  try {
    const parsed = new URL(url)
    if (parsed.username || parsed.password || !parsed.hostname.includes('.')) return null
    const host = parsed.hostname
    const site = SITES.find(([, domains]) => domains.some((d) => host === d || host.endsWith(`.${d}`)))
    return (site?.[0] as Exclude<Platform, 'home'>) ?? 'web'
  } catch {
    return null
  }
}

export interface Share {
  platform: Exclude<Platform, 'home'>
  url: string
  title: string
  author: string
}

/** 从整段分享文案里找出链接和标题 */
export function parseShare(text: string): Share | null {
  const links = text.match(/https?:\/\/[^\s<>"'，。！？、；：”’）】》]+/gi) ?? []
  let web: Share | null = null
  for (const link of links) {
    const url = link.replace(/[.,;!?)\]]+$/, '')
    const platform = platformFor(url)
    if (!platform) continue
    const share = { platform, url, ...shareTitle(text) }
    if (platform !== 'web') return share
    web ??= share
  }
  return web
}

/** 只在文案明确标了标题时才带出来，避免把整段口令当菜名 */
function shareTitle(text: string): Pick<Share, 'title' | 'author'> {
  const heading = text.match(/【([^】\n]+)】/)
  if (!heading) return { title: '', author: '' }
  // 小红书：【标题 - 作者 | 小红书 - 你的生活兴趣社区】
  const [head] = heading[1].split(/\s*[|｜]\s*/)
  const parts = head.split(/\s+-\s+/)
  let author = parts.length > 1 ? parts.at(-1)!.trim() : ''
  let title = (parts.length > 1 ? parts.slice(0, -1).join(' - ') : head).trim()
  // 抖音：看看【老王的作品】红烧肉这样做 # 美食 https://…
  const work = title.match(/^(.+?)的(?:图文)?作品$/)
  if (work) {
    author = work[1]
    title = text
      .slice(heading.index! + heading[0].length)
      .split(/[#\n]|https?:/)[0]
      .trim()
  }
  title = title
    .replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '')
    .replace(/的?(?:家常)?(?:做法|教程)$/, '')
    .trim()
  return { title: title.length <= 30 ? title : '', author: author.slice(0, 80) }
}
