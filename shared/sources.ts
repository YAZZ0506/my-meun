export const PLATFORMS = { home: '自家经验', red: '小红书', douyin: '抖音' } as const
export type Platform = keyof typeof PLATFORMS

const sites = {
  red: ['xiaohongshu.com', 'xhslink.com'],
  douyin: ['douyin.com', 'iesdouyin.com'],
} as const

/** 只认平台自己的网页链接。不跟随短链，不在 Mac 上请求第三方内容。 */
export function platformFor(url: string): Exclude<Platform, 'home'> | null {
  if (!/^https?:\/\/[^\s\\]+$/i.test(url)) return null
  try {
    const parsed = new URL(url)
    if (parsed.username || parsed.password || parsed.port) return null
    for (const key of ['red', 'douyin'] as const) {
      if (sites[key].some((domain) => parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`))) return key
    }
  } catch {
    return null
  }
  return null
}

export function parseShare(text: string) {
  const links = text.match(/https?:\/\/[^\s<>"'，。！？、；：”’）】》]+/gi) ?? []
  for (const link of links) {
    const url = link.replace(/[.,;!?)\]]+$/, '')
    const platform = platformFor(url)
    if (!platform) continue
    // 只有文案中明确标了标题时才尝试带出，避免把整段口令当作菜名。
    const heading = text.match(/【([^】\n]+)】/)?.[1] ?? ''
    const title = heading.split(/\s+-\s+|\s*[|｜]\s*/)[0].trim()
    return { platform, url, title: title.length <= 80 && !title.includes('的作品') ? title : '' }
  }
  return null
}

/** 标题与正文在同一行或分行都可识别。没把握归类的行留在做法里，由人校对。 */
export function splitOcr(text: string) {
  const parts = { ingredients: [] as string[], steps: [] as string[] }
  let section: keyof typeof parts = 'steps'
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    const heading = line.match(
      /^(?:[【「《]\s*)?(食材(?:准备|清单)?|准备食材|用料|材料|原料|配料|调料|主料|辅料|做法(?:步骤)?|制作步骤|烹饪步骤|步骤|制作方法|小贴士|注意事项)\s*(?:[】」》]|[：:]|$)\s*[：:]?\s*(.*)$/,
    )
    if (!heading) {
      parts[section].push(line)
      continue
    }
    const [, label, body] = heading
    section = /步骤|做法|制作方法|小贴士|注意事项/.test(label) ? 'steps' : 'ingredients'
    if (/调料|主料|辅料|小贴士|注意事项/.test(label)) parts[section].push(`${label}：${body}`)
    else if (body) parts[section].push(body)
  }
  return { ingredients: parts.ingredients.join('\n'), steps: parts.steps.join('\n') }
}
