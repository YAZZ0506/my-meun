// 我们：一起吃了多少顿、谁做得多、最爱哪道，还有这部手机的设置
import {
  IconArrowsExchange,
  IconChevronRight,
  IconCloudCheck,
  IconCloudOff,
  IconDatabase,
  IconDoorExit,
  IconInfoCircle,
  IconPhotoPlus,
  IconRefresh,
  IconShare2,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useLiveQuery } from 'dexie-react-hooks'
import { type ReactNode, useMemo, useState } from 'react'
import { type Cook, type Member, PEOPLE, type Person, PLACES, type Place, type Recipe } from '@shared/model'
import { Icon, Mascot, Scene } from '@/art/Art'
import { AVATAR_IDS, AVATARS, type AvatarId } from '@/art/mascot'
import { mealScore } from '@/components/cards'
import { Sheet } from '@/components/Sheet'
import { showToast } from '@/components/Toast'
import { DishCover, Face, NameArt, Paws, SectionTitle, Segmented, useGo, useHome } from '@/components/ui'
import { messageOf } from '@/lib/api'
import { cx } from '@/lib/cx'
import { db } from '@/lib/db'
import { fresh, PLACE_INFO, scoreOf } from '@/lib/kitchen'
import { useOffline } from '@/lib/offline'
import { setMe, usePref } from '@/lib/prefs'
import { backupNow, save, syncNow, useSync } from '@/lib/sync'

type Span = 'month' | 'year' | 'all'
const SPANS: { value: Span; label: string }[] = [
  { value: 'month', label: '这个月' },
  { value: 'year', label: '今年' },
  { value: 'all', label: '一直以来' },
]
/** 三种颜色按固定顺序给三种地方，色弱也分得开 */
const PLACE_COLORS: Record<Place, string> = { home: '#E06B4E', out: '#3F86C8', takeout: '#DB9C17' }

function Where({ counts }: { counts: Record<Place, number> }) {
  const total = PLACES.reduce((sum, p) => sum + counts[p], 0)
  const present = PLACES.filter((p) => counts[p])
  return (
    <section className="card px-4 py-3.5">
      <h3 className="text-[15px] font-semibold">在哪儿吃的</h3>
      <div
        role="img"
        aria-label={present.map((p) => `${PLACE_INFO[p].label} ${counts[p]} 顿`).join('，')}
        className="mt-2.5 flex h-7 gap-[2px]"
      >
        {present.map((p) => {
          const share = counts[p] / total
          return (
            <span
              key={p}
              title={`${PLACE_INFO[p].label} ${counts[p]} 顿`}
              className="num flex min-w-2 items-center rounded-[4px] pl-2 text-[13px] font-semibold"
              style={{
                flexGrow: counts[p],
                flexBasis: 0,
                background: PLACE_COLORS[p],
                color: p === 'out' ? '#fff' : '#2b1d16',
              }}
            >
              {share >= 0.16 && `${Math.round(share * 100)}%`}
            </span>
          )
        })}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[14px]">
        {PLACES.map((p) => (
          <li key={p} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: PLACE_COLORS[p] }} />
            {PLACE_INFO[p].label}
            <span className="num text-mute">{counts[p]} 顿</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Chefs({ cooks }: { cooks: Cook[] }) {
  const { k } = useHome()
  const alone = (p: Person) => cooks.filter((c) => c.chefs.length === 1 && c.chefs[0] === p).length
  const both = cooks.filter((c) => c.chefs.length > 1).length
  const counts = PEOPLE.map((p) => ({ p, n: alone(p) + both }))
  const max = Math.max(1, ...counts.map((c) => c.n))
  return (
    <section className="card px-4 py-3.5">
      <h3 className="text-[15px] font-semibold">
        谁下厨多
        {both > 0 && <span className="ml-2 text-[13px] font-normal text-mute">一起做的 {both} 道，两边都算</span>}
      </h3>
      <ul className="mt-2 flex flex-col gap-1.5">
        {counts.map(({ p, n }) => (
          <li key={p} className="flex items-center gap-2.5" title={`${k.names[p]}做了 ${n} 道`}>
            <Face id={p} size={34} hat={n === max && n > 0} />
            <span className="w-14 truncate text-[14px]">{k.names[p]}</span>
            <span className="flex h-5 flex-1 items-center gap-2">
              <span
                className="h-full rounded-r-[4px]"
                style={{ width: `${(n / max) * 82}%`, minWidth: n ? 6 : 0, background: AVATARS[k.avatars[p]].color }}
              />
              <span className="num text-[14px] font-semibold">{n}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DishLine({ recipe, name, value, rank }: { recipe?: Recipe; name: string; value: ReactNode; rank?: number }) {
  const go = useGo()
  return (
    <li>
      <button
        type="button"
        disabled={!recipe}
        onClick={() => recipe && go(`/recipes/${recipe.id}`)}
        className="flex w-full items-center gap-3 py-2 pr-4 pl-3 text-left"
      >
        {rank && <span className="num w-4 text-center text-[14px] text-mute">{rank}</span>}
        <span className="frame h-11 w-11 shrink-0 !rounded-xl">
          {recipe ? <DishCover recipe={recipe} /> : <NameArt name={name} />}
        </span>
        <span className="min-w-0 flex-1 truncate text-[15px]">{name}</span>
        <span className="num text-[14px] text-mute">{value}</span>
      </button>
    </li>
  )
}

function Stats() {
  const { k } = useHome()
  const [span, setSpan] = useState<Span>('month')
  const data = useMemo(() => {
    const prefix = span === 'all' ? '' : dayjs().format(span === 'month' ? 'YYYY-MM' : 'YYYY')
    const meals = k.diary.filter((m) => m.at.startsWith(prefix))
    const cooks = meals.flatMap((m) => k.byMeal.get(m.id) ?? [])
    const where = Object.fromEntries(PLACES.map((p) => [p, meals.filter((m) => m.place === p).length])) as Record<
      Place,
      number
    >
    const often = new Map<string, { name: string; n: number }>()
    for (const c of cooks)
      often.set(c.recipeId, {
        name: k.recipes.get(c.recipeId)?.name ?? c.recipeName,
        n: (often.get(c.recipeId)?.n ?? 0) + 1,
      })
    const spots = new Map<string, { n: number; scores: number[] }>()
    for (const m of meals) {
      if (!m.spot) continue
      const spot = spots.get(m.spot) ?? { n: 0, scores: [] }
      spot.n++
      const score = mealScore(k, m, [])
      if (score) spot.scores.push(score)
      spots.set(m.spot, spot)
    }
    return {
      meals,
      cooks,
      where,
      often: [...often].sort((a, b) => b[1].n - a[1].n).slice(0, 5),
      spots: [...spots].sort((a, b) => b[1].n - a[1].n).slice(0, 5),
    }
  }, [k, span])
  const favorites = PEOPLE.map((p) => {
    const best = k.dishes.map((r) => ({ r, score: scoreOf(k, r, p) })).sort((a, b) => b.score - a.score)[0]
    return { p, best: best?.score >= 4 ? best : undefined }
  }).filter((f) => f.best)

  return (
    <div className="flex flex-col gap-3">
      <Segmented label="看哪段时间" value={span} onChange={setSpan} options={SPANS} />
      {data.meals.length ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Where counts={data.where} />
          {data.cooks.length > 0 && <Chefs cooks={data.cooks} />}
          {data.often.length > 0 && (
            <section className="card overflow-hidden pt-3.5">
              <h3 className="px-4 pb-1 text-[15px] font-semibold">做得最多</h3>
              <ol className="rows">
                {data.often.map(([id, { name, n }], i) => (
                  <DishLine key={id} rank={i + 1} recipe={k.recipes.get(id)} name={name} value={`${n} 次`} />
                ))}
              </ol>
            </section>
          )}
          {data.spots.length > 0 && (
            <section className="card overflow-hidden pt-3.5">
              <h3 className="px-4 pb-1 text-[15px] font-semibold">常去的店</h3>
              <ol className="rows">
                {data.spots.map(([name, { n, scores }]) => (
                  <li key={name} className="flex items-center gap-3 px-4 py-2.5">
                    <Icon name="store" size={30} />
                    <span className="min-w-0 flex-1 truncate text-[15px]">{name}</span>
                    {scores.length > 0 && <Paws score={scores.reduce((a, b) => a + b, 0) / scores.length} size={14} />}
                    <span className="num text-[14px] text-mute">{n} 次</span>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      ) : (
        <p className="rounded-2xl border-[1.5px] border-dashed border-dash py-7 text-center text-[14px] text-mute">
          这段时间还没有记录
        </p>
      )}
      {favorites.length > 0 && (
        <section className="card overflow-hidden pt-3.5">
          <h3 className="px-4 pb-1 text-[15px] font-semibold">各自最爱</h3>
          <ul className="rows">
            {favorites.map(({ p, best }) => (
              <li key={p} className="flex items-center pl-3">
                <Face id={p} size={36} mood="love" />
                <ul className="min-w-0 flex-1">
                  <DishLine recipe={best!.r} name={best!.r.name} value={<Paws score={best!.score} size={14} />} />
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function MemberSheet({ id, onClose }: { id: Person; onClose: () => void }) {
  const { k } = useHome()
  const [name, setName] = useState(k.names[id])
  const [avatar, setAvatar] = useState<AvatarId>(k.avatars[id])
  const other = PEOPLE.find((p) => p !== id)!
  const submit = async () => {
    try {
      const old = await db.docs.get(id)
      await save([{ ...(old ?? fresh()), id, kind: 'member', name: name.trim(), avatar } as Member])
      onClose()
    } catch (e) {
      showToast(messageOf(e))
    }
  }
  return (
    <Sheet title="昵称和形象" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <div className="mb-4 flex justify-center">
          <Mascot avatar={avatar} size={88} hat className="anim-bob" />
        </div>
        <input
          className="field text-center"
          value={name}
          maxLength={16}
          aria-label="昵称"
          placeholder="昵称"
          onChange={(e) => setName(e.target.value)}
        />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {AVATAR_IDS.map((a) => {
            const taken = k.avatars[other] === a
            return (
              <button
                type="button"
                key={a}
                disabled={taken}
                aria-pressed={avatar === a}
                onClick={() => setAvatar(a)}
                className={cx(
                  'press flex flex-col items-center gap-1 rounded-2xl border-[1.5px] py-2.5 text-[13px] disabled:opacity-45',
                  avatar === a ? 'border-ink' : 'border-transparent',
                )}
                style={{ background: AVATARS[a].tint }}
              >
                <Mascot avatar={a} size={48} />
                {taken ? `${k.names[other]}在用` : AVATARS[a].label}
              </button>
            )
          })}
        </div>
        <button type="submit" className="btn btn-main mt-4 w-full" disabled={!name.trim()}>
          保存
        </button>
      </form>
    </Sheet>
  )
}

function ShareHelp({ onClose }: { onClose: () => void }) {
  const address = `${location.origin}/recipes/new#share=`
  return (
    <Sheet title="从小红书、抖音存菜谱" onClose={onClose}>
      <div className="flex flex-col gap-4 pb-2 text-[15px] leading-relaxed">
        <section>
          <h3 className="font-semibold">最省事的办法</h3>
          <p className="text-mute">
            在原帖里复制文案或者链接，回来点「存菜谱 → 粘贴做法」。只有图的，截图下来用「截图识字」。
          </p>
        </section>
        <section>
          <h3 className="font-semibold">从分享菜单直接过来</h3>
          <ol className="list-decimal pl-5 text-mute">
            <li>打开 iPhone 的「快捷指令」，新建一个，打开「在共享表单中显示」，接收文本和 URL。</li>
            <li>加一步「URL 编码」，对象选快捷指令的输入。</li>
            <li>加一步「文本」，写下面这个地址，末尾接上编码后的结果。</li>
            <li>最后加一步「打开 URL」。</li>
          </ol>
        </section>
        <code className="rounded-xl border-[1.5px] border-dash bg-white px-3 py-2.5 text-[13px] break-all select-all">
          {address}
        </code>
      </div>
    </Sheet>
  )
}

function Row({
  icon,
  label,
  value,
  onClick,
  disabled,
}: {
  icon: ReactNode
  label: string
  value?: ReactNode
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] disabled:opacity-50"
    >
      <span className="flex w-8 justify-center">{icon}</span>
      <span className="flex-1">{label}</span>
      {value && <span className="max-w-[55%] truncate text-right text-[13px] text-mute">{value}</span>}
      {onClick && <IconChevronRight size={18} className="shrink-0 text-faint" />}
    </button>
  )
}

const when = (at?: number) => {
  if (!at) return '还没有'
  const d = dayjs(at)
  return d.isSame(dayjs(), 'day')
    ? d.format('H:mm')
    : d.isSame(dayjs().subtract(1, 'day'), 'day')
      ? `昨天 ${d.format('H:mm')}`
      : d.format('M月D日 H:mm')
}

function Settings() {
  const { k, me } = useHome()
  const go = useGo()
  const { phase, message, lastBackupAt } = useSync()
  const offline = useOffline()
  const point = useLiveQuery(() => db.info.get('sync'))
  const pending = useLiveQuery(
    async () =>
      (await db.docs.where('dirty').equals(1).count()) + (await db.photos.where('state').equals('upload').count()),
    [],
    0,
  )
  const coming = useLiveQuery(() => db.photos.where('state').equals('download').count(), [], 0)
  const [weekStart, setWeekStart] = usePref<0 | 1>('weekStart', 1)
  const [editing, setEditing] = useState<Person>()
  const [help, setHelp] = useState(false)
  const [busy, setBusy] = useState(false)
  const online = phase === 'idle' || phase === 'syncing'
  const waiting = [pending && `${pending} 项待传`, coming && `${coming} 张照片待收`].filter(Boolean).join('，')
  const status = {
    checking: '正在连接…',
    syncing: '正在同步…',
    idle: waiting || `${when(point?.lastSyncAt)} 同步过`,
    offline: waiting || `没连上 Mac，上次 ${when(point?.lastSyncAt)}`,
    locked: '要重新输口令',
    error: message || '同步出了问题',
  }[phase]
  const away =
    offline.state === 'insecure'
      ? '这个图标是 http 地址，手机不会存下离线的页面，出门后点开就是一片白。给 Mac 上的厨房配好 https，再用新地址重新添加到主屏幕。换之前先看上面：同步过、没有待传的，才不会落下东西。'
      : offline.state === 'failed' && `离线的页面没有存成（${offline.reason}）。在家重新打开一次试试。`
  const backup = async () => {
    setBusy(true)
    try {
      await backupNow()
      showToast('备份好了')
    } catch (e) {
      showToast(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const other = PEOPLE.find((p) => p !== me)!
  const swap = (to: Person, from: Person) => {
    setMe(to)
    showToast(`现在是${k.names[to]}的手机了`, { label: '换回来', run: () => setMe(from) })
  }

  return (
    <div className="grid gap-5 md:grid-cols-2 md:items-start">
      <section>
        <SectionTitle>我们俩</SectionTitle>
        <div className="card rows overflow-hidden">
          {PEOPLE.map((p) => (
            <Row
              key={p}
              icon={<Face id={p} size={34} />}
              label={k.names[p]}
              value={p === me ? '这部手机' : undefined}
              onClick={() => setEditing(p)}
            />
          ))}
          <Row
            icon={<IconArrowsExchange size={21} />}
            label={`这部手机换成${k.names[other]}的`}
            onClick={() => swap(other, me)}
          />
        </div>
      </section>
      <section>
        <SectionTitle>同步和备份</SectionTitle>
        <div className="card rows overflow-hidden">
          <Row
            icon={
              phase === 'offline' ? (
                <IconCloudOff size={21} />
              ) : online && !waiting ? (
                <IconCloudCheck size={21} className="text-mint-deep" />
              ) : (
                <IconRefresh size={21} className={phase === 'syncing' ? 'animate-spin' : undefined} />
              )
            }
            label="同步"
            value={status}
            onClick={() => void syncNow()}
          />
          <Row
            icon={<IconDatabase size={21} />}
            label="备份到 Mac"
            value={busy ? '正在备份…' : online ? `上次 ${when(lastBackupAt)}` : '连上 Mac 才能备份'}
            disabled={busy || !online}
            onClick={() => void backup()}
          />
          <div className="flex items-center gap-3 px-4 py-3 text-[15px]">
            <span className="flex w-8 justify-center">
              <IconDoorExit size={21} />
            </span>
            <span className="flex-1">在外面打开</span>
            <span className={cx('text-[13px]', away ? 'text-tomato-deep' : 'text-mute')}>
              {{ ready: '可以', saving: '还在准备', insecure: '打不开', failed: '打不开' }[offline.state]}
            </span>
          </div>
        </div>
        {away && <p className="mt-2 px-1 text-[13px] leading-relaxed text-tomato-deep">{away}</p>}
        <p className="mt-2 px-1 text-[13px] leading-relaxed text-mute">
          写的东西先存在手机里，回家连上 Wi-Fi 会自动传到 Mac，另一部手机也就看到了。Mac 每天自动备份。
        </p>
      </section>
      <section>
        <SectionTitle>其他</SectionTitle>
        <div className="card rows overflow-hidden">
          <Row icon={<IconPhotoPlus size={21} />} label="从相册补记以前的饭" onClick={() => go('/meals/import')} />
          <Row icon={<IconShare2 size={21} />} label="从小红书、抖音存菜谱" onClick={() => setHelp(true)} />
          <div className="flex items-center gap-3 py-2 pr-3 pl-4 text-[15px]">
            <span className="flex w-8 justify-center">
              <IconInfoCircle size={21} />
            </span>
            <span className="flex-1">日历从哪天开始</span>
            <Segmented
              label="日历从哪天开始"
              value={String(weekStart)}
              onChange={(v) => setWeekStart(Number(v) as 0 | 1)}
              options={[
                { value: '1', label: '周一' },
                { value: '0', label: '周日' },
              ]}
            />
          </div>
        </div>
      </section>
      {editing && <MemberSheet id={editing} onClose={() => setEditing(undefined)} />}
      {help && <ShareHelp onClose={() => setHelp(false)} />}
    </div>
  )
}

export default function Us() {
  const { k, duo } = useHome()
  const first = k.diary.at(-1)
  const days = first ? dayjs().startOf('day').diff(dayjs(first.at).startOf('day'), 'day') + 1 : 0
  return (
    <div className="pb-6">
      <header className="safe-top pb-3">
        <h1 className="text-[22px] font-bold">我们</h1>
      </header>
      <section className="card flex items-center gap-1 overflow-hidden !bg-butter-soft pt-3 pl-4">
        <div className="min-w-0 flex-1 pb-3">
          {k.diary.length ? (
            <>
              <p className="text-[14px] text-mute">一起吃了</p>
              <p>
                <span className="text-[44px] leading-none font-bold">{k.diary.length}</span>
                <span className="ml-1.5 text-[16px]">顿饭</span>
              </p>
              <p className="mt-1.5 text-[13px] text-mute">
                {dayjs(first!.at).format('YYYY 年 M 月 D 日')}开始记，第 {days} 天
              </p>
            </>
          ) : (
            <>
              <p className="text-[19px] leading-snug font-semibold">记下第一顿饭，这里就有故事了</p>
              <p className="mt-1.5 text-[13px] text-mute">存了 {k.dishes.length} 道菜谱</p>
            </>
          )}
        </div>
        <Scene name="table" duo={duo} className="w-[46%] max-w-[230px] shrink-0 self-end [&>svg]:-mb-1" />
      </section>
      {k.diary.length > 0 && (
        <div className="mt-5">
          <Stats />
        </div>
      )}
      <div className="mt-7">
        <Settings />
      </div>
      <p className="mt-7 text-center text-[12px] text-faint">喵汪厨房 2.0</p>
    </div>
  )
}
