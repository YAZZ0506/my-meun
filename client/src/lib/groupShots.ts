import dayjs from 'dayjs'

export interface Shot {
  id: string
  /** 拍摄时间，读不到是 null */
  at: string | null
}

/** 前后隔不到两小时的算同一顿；读不到时间的放在最后一组 */
export function groupShots(shots: Shot[], gap = 120): { ids: string[]; at: string | null }[] {
  const timed = shots.filter((s): s is { id: string; at: string } => !!s.at).sort((a, b) => a.at.localeCompare(b.at))
  const groups: { ids: string[]; at: string | null; last: string }[] = []
  for (const shot of timed) {
    const current = groups.at(-1)
    if (current && dayjs(shot.at).diff(dayjs(current.last), 'minute') <= gap) {
      current.ids.push(shot.id)
      current.last = shot.at
    } else groups.push({ ids: [shot.id], at: shot.at, last: shot.at })
  }
  const unknown = shots.filter((s) => !s.at).map((s) => s.id)
  return [
    ...groups.reverse().map(({ ids, at }) => ({ ids, at })),
    ...(unknown.length ? [{ ids: unknown, at: null }] : []),
  ]
}
