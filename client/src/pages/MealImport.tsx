// 从相册补记：一次选很多张，按拍摄时间自动分成一顿一顿
import { IconX } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useState } from 'react'
import { type Meal, PLACES, type Place } from '@shared/model'
import { Icon, Peek } from '@/art/Art'
import { Photo, PhotoInput } from '@/components/photos'
import { celebrate, showToast } from '@/components/Toast'
import { PageHeader, Segmented, useGo, useHome } from '@/components/ui'
import { messageOf } from '@/lib/api'
import type { Photo as PhotoData } from '@/lib/db'
import { groupShots, type Shot } from '@/lib/groupShots'
import { dayName, minuteOf, newMeal, PERIOD_ICONS, periodAt, PLACE_INFO, shortDate, weekday } from '@/lib/kitchen'
import { importPhoto, takenAt } from '@/lib/photos'
import { save } from '@/lib/sync'

interface Entry {
  key: string
  photos: string[]
  at: string
  /** 照片里没有拍摄时间，要自己填 */
  unknown: boolean
  place: Place
  /** 那个时间已经记过一顿：照片并进去 */
  into?: Meal
}

export default function MealImport() {
  const { k, duo } = useHome()
  const go = useGo()
  const [photos, setPhotos] = useState<PhotoData[]>([])
  const [entries, setEntries] = useState<Entry[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number }>()
  const [saving, setSaving] = useState(false)

  const pick = async (files: File[]) => {
    setProgress({ done: 0, total: files.length })
    const shots: Shot[] = []
    const added: PhotoData[] = []
    let bad = 0
    for (const [i, file] of files.entries()) {
      try {
        const [photo, time] = [await importPhoto(file), await takenAt(file)]
        added.push(photo)
        shots.push({ id: photo.id, at: time ? minuteOf(time) : null })
      } catch {
        bad++
      }
      setProgress({ done: i + 1, total: files.length })
    }
    setPhotos(added)
    setEntries(
      groupShots(shots).map(({ ids, at }) => {
        const into = at ? k.diary.find((m) => Math.abs(dayjs(m.at).diff(dayjs(at), 'minute')) <= 90) : undefined
        return {
          key: ids[0],
          photos: ids,
          at: into?.at ?? at ?? minuteOf(dayjs()),
          unknown: !at,
          place: into?.place ?? 'home',
          into,
        }
      }),
    )
    setProgress(undefined)
    if (bad) showToast(`有 ${bad} 张打不开，跳过了`)
  }
  const patch = (key: string, change: Partial<Entry>) =>
    setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...change } : e)))

  const submit = async () => {
    setSaving(true)
    try {
      const docs = entries.map((e) => {
        if (e.into) return { ...e.into, photos: [...new Set([...e.into.photos, ...e.photos])] }
        const time = dayjs(e.at)
        return { ...newMeal(time), period: periodAt(time), place: e.place, photos: e.photos }
      })
      await save(docs, photos)
      go('/', true)
      celebrate(duo.left, duo.right)
      showToast(`补记了 ${docs.length} 顿`)
    } catch (e) {
      showToast(messageOf(e))
      setSaving(false)
    }
  }

  return (
    <div className="page pb-32">
      <PageHeader title="从相册补记" back="/" />
      {!entries.length ? (
        <div className="flex flex-col items-center pt-6 text-center">
          <div className="relative w-full max-w-[300px]">
            <Peek duo={duo} mood={progress ? 'wow' : 'happy'} width={190} className="relative z-10 mx-auto" />
            <div className="gingham h-12 rounded-b-2xl border-[1.5px] border-ink" />
          </div>
          {progress ? (
            <div className="mt-8 w-full max-w-[300px]">
              <div className="h-4 overflow-hidden rounded-full border-[1.5px] border-ink bg-white">
                <div
                  className="h-full bg-tomato transition-[width]"
                  style={{ width: `${(progress.done / progress.total) * 100}%` }}
                />
              </div>
              <p className="num mt-2 text-[14px] text-mute">
                正在整理 {progress.done} / {progress.total}
              </p>
            </div>
          ) : (
            <>
              <h2 className="mt-7 text-[19px] font-semibold">把以前拍的饭都搬进来</h2>
              <p className="mt-2 max-w-[290px] text-[14px] leading-relaxed text-balance text-mute">
                从相册多选一些，会按拍摄时间分成一顿一顿。同一顿的照片会放在一起，已经记过的会加进那顿里。
              </p>
              <PhotoInput label="从相册选照片" onPick={(files) => void pick(files)} className="btn btn-main mt-6">
                选照片
              </PhotoInput>
            </>
          )}
        </div>
      ) : (
        <>
          <p className="mb-3 text-[14px] text-mute">
            {photos.length} 张照片分成了 {entries.length} 顿，时间不对可以改。
          </p>
          <ul className="flex flex-col gap-3">
            {entries.map((e) => {
              const period = e.into?.period ?? periodAt(dayjs(e.at))
              return (
                <li key={e.key} className="card overflow-hidden">
                  <div className="flex items-center gap-2 px-3 pt-2.5">
                    <Icon name={PERIOD_ICONS[period]} size={26} />
                    <h3 className="min-w-0 flex-1 text-[16px] font-semibold">
                      {dayName(e.at.slice(0, 10))}
                      {period}
                      <span className="ml-1.5 text-[13px] font-normal text-mute">{weekday(e.at.slice(0, 10))}</span>
                    </h3>
                    <button
                      type="button"
                      aria-label="这顿不记"
                      onClick={() => setEntries((list) => list.filter((x) => x.key !== e.key))}
                      className="press flex h-9 w-9 items-center justify-center text-mute"
                    >
                      <IconX size={20} />
                    </button>
                  </div>
                  <div className="strip gap-2 px-3 py-2">
                    {e.photos.map((id) => (
                      <span key={id} className="frame h-22 w-22 shrink-0">
                        <Photo id={id} draft={photos.find((p) => p.id === id)} />
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-col gap-2 px-3 pb-3">
                    {e.into ? (
                      <p className="rounded-xl bg-mint-soft px-3 py-2 text-[14px]">
                        {shortDate(e.into.at)}已经记过这顿{period}，照片会加进去
                      </p>
                    ) : (
                      <>
                        {e.unknown && (
                          <p className="text-[13px] text-tomato-deep">这几张没有拍摄时间，填一下是哪天吃的</p>
                        )}
                        <input
                          type="datetime-local"
                          aria-label="吃饭时间"
                          className="field num"
                          value={e.at}
                          onChange={(ev) =>
                            ev.target.value && patch(e.key, { at: ev.target.value.slice(0, 16), unknown: false })
                          }
                        />
                        <Segmented<Place>
                          label="在哪儿吃的"
                          value={e.place}
                          onChange={(place) => patch(e.key, { place })}
                          options={PLACES.map((p) => ({ value: p, label: PLACE_INFO[p].label }))}
                        />
                      </>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="dock">
            <button type="button" className="btn btn-main w-full" disabled={saving} onClick={() => void submit()}>
              {saving ? '正在保存…' : `记下这 ${entries.length} 顿`}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
