import { IconEye, IconEyeOff, IconWifi } from '@tabler/icons-react'
import { type FormEvent, useState } from 'react'
import { PEOPLE } from '@shared/model'
import { Mascot, Scene } from '@/art/Art'
import { AVATARS } from '@/art/mascot'
import { DEFAULT_DUO } from '@/art/scenes'
import { api, messageOf } from '@/lib/api'
import type { Kitchen } from '@/lib/kitchen'
import { setMe } from '@/lib/prefs'
import { syncNow, useSync } from '@/lib/sync'

/** 第一次连上家里的 Mac：输一次家庭口令 */
export function Unlock() {
  const { phase } = useSync()
  const [code, setCode] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.unlock(code)
      await syncNow()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-2 py-8">
      <Scene name="kitchen" duo={DEFAULT_DUO} className="w-full max-w-[340px]" />
      <h1 className="mt-6 text-[30px] font-bold tracking-[.06em]">喵汪厨房</h1>
      <p className="mt-1 text-[15px] text-mute">两个人的菜谱和餐桌日记</p>
      <form onSubmit={submit} className="mt-7 w-full max-w-[320px]">
        <div className="relative">
          <input
            className="field h-13 !pr-12 text-center !text-[18px] tracking-widest placeholder:text-[16px] placeholder:tracking-normal"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            required
            maxLength={200}
            value={code}
            onChange={(e) => {
              setCode(e.target.value)
              setError('')
            }}
            placeholder="家庭口令"
            aria-label="家庭口令"
          />
          <button
            type="button"
            aria-label={show ? '藏起口令' : '看看口令'}
            onClick={() => setShow(!show)}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-mute"
          >
            {show ? <IconEyeOff size={20} /> : <IconEye size={20} />}
          </button>
        </div>
        <p role="alert" className="flex min-h-9 items-center justify-center text-center text-[14px] text-tomato-deep">
          {error || (phase === 'offline' && '没连上家里的 Mac，先连上家里的 Wi-Fi')}
        </p>
        <button type="submit" className="btn btn-main w-full" disabled={busy || !code.trim()}>
          {busy ? '正在开门…' : '进厨房'}
        </button>
      </form>
      <p className="mt-6 flex items-center gap-1.5 text-[13px] text-mute">
        <IconWifi size={16} />
        每部手机只用输一次，要连着家里的 Wi-Fi
      </p>
    </main>
  )
}

/** 选这部手机是谁的 */
export function Who({ k }: { k: Kitchen }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-2 py-8">
      <h1 className="text-[25px] font-bold">这部手机是谁的？</h1>
      <p className="mt-1 text-[15px] text-mute">菜谱和日记两个人都能看，这里只管署名</p>
      <div className="mt-8 grid w-full max-w-[380px] grid-cols-2 gap-3">
        {PEOPLE.map((p) => (
          <button
            type="button"
            key={p}
            onClick={() => setMe(p)}
            className="card press flex flex-col items-center pt-6 pb-5"
            style={{ background: AVATARS[k.avatars[p]].tint }}
          >
            <Mascot avatar={k.avatars[p]} size={92} hat />
            <span className="mt-3 text-[18px] font-semibold">我是{k.names[p]}</span>
          </button>
        ))}
      </div>
      <p className="mt-6 text-[13px] text-mute">昵称和形象以后可以在「我们」里改</p>
    </main>
  )
}
