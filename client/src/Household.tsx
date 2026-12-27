import {
  IconArrowRight,
  IconCheck,
  IconChevronRight,
  IconCloudCheck,
  IconDeviceFloppy,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconRefresh,
  IconWifi,
  IconWifiOff,
} from '@tabler/icons-react'
import dayjs from 'dayjs'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { DEFAULT_NAMES, PEOPLE, type Person } from '../../shared/model'
import { api, messageOf } from './api'
import { db } from './db'
import { fresh } from './kitchen'
import { backupNow, save, syncNow, useSync } from './sync'
import { Avatar, Modal, notify, Top, useHome } from './ui'

export function Unlock() {
  const { phase } = useSync()
  const [value, setValue] = useState('')
  const [show, toggle] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.unlock(value)
      await syncNow()
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="welcome">
      <div className="welcome-card">
        <div className="welcome-art">
          <img src="/kitchen-scene.svg" className="scene" alt="猫咪和柴犬在一起做饭" />
        </div>
        <form onSubmit={submit} className="welcome-form">
          <h1>喵汪厨房</h1>
          <p>两个人的菜谱和餐桌日记</p>
          <label htmlFor="family-code">家庭口令</label>
          <div className="password">
            <input
              id="family-code"
              type={show ? 'text' : 'password'}
              required
              maxLength={200}
              autoComplete="current-password"
              placeholder="输入厨房口令"
              value={value}
              onChange={(e) => {
                setError('')
                setValue(e.target.value)
              }}
            />
            <button type="button" aria-label={show ? '隐藏口令' : '显示口令'} onClick={() => toggle(!show)}>
              {show ? <IconEyeOff size={20} /> : <IconEye size={20} />}
            </button>
          </div>
          {(error || phase === 'offline') && (
            <p role="alert" className="error">
              {error || '未连上 Mac，请连接家里的 Wi-Fi 后再试'}
            </p>
          )}
          <button type="submit" className="btn primary wide" disabled={busy || !value.trim()}>
            {busy ? '正在连接…' : '进入厨房'}
            <IconArrowRight size={20} />
          </button>
          <small>
            <IconWifi size={16} />
            在家里 Wi-Fi 下连接，首次使用需验证
          </small>
        </form>
      </div>
    </main>
  )
}

export function Who({ names, choose }: { names: typeof DEFAULT_NAMES; choose: (id: Person) => void }) {
  return (
    <main className="welcome">
      <section className="who">
        <h1>今天谁掌勺？</h1>
        <p>选一下这部手机的主人，记菜时可以换。</p>
        <div>
          {PEOPLE.map((id) => (
            <button className="person-tile" key={id} onClick={() => choose(id)}>
              <Avatar id={id} size={94} />
              <strong>我是{names[id]}</strong>
            </button>
          ))}
        </div>
      </section>
    </main>
  )
}

export function useStatus() {
  const sync = useSync()
  const pending = useLiveQuery(
    async () => {
      const [docs, uploads, downloads] = await Promise.all([
        db.docs.where('dirty').equals(1).count(),
        db.photos.where('state').equals('upload').count(),
        db.photos.where('state').equals('download').count(),
      ])
      return docs + uploads + downloads
    },
    [],
    0,
  )
  const status = {
    idle: pending ? `${pending} 项待同步` : '已同步',
    offline: '未连上 Mac',
    checking: '连接中',
    syncing: '同步中',
    locked: '待解锁',
    error: '同步失败',
  }
  return { ...sync, pending, label: status[sync.phase] }
}

function Rename({ id, close }: { id: Person; close: () => void }) {
  const { k } = useHome()
  const [name, set] = useState(k.names[id])
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    try {
      const original = await db.docs.get(id)
      await save([{ ...(original ?? fresh()), id, kind: 'member', name: name.trim() }])
      close()
    } catch (err) {
      setError(messageOf(err))
    }
  }
  return (
    <Modal title="修改昵称" close={close}>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          两部手机都会显示这个昵称
          <input required maxLength={16} value={name} onChange={(e) => set(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button type="submit" className="btn primary" disabled={!name.trim()}>
          保存昵称
        </button>
      </form>
    </Modal>
  )
}

function formatTime(stamp?: number) {
  return stamp ? dayjs(stamp).format('YYYY.MM.DD HH:mm') : '暂无'
}

export function Household() {
  const { k, me, choose } = useHome()
  const { message, phase, label, lastBackupAt, pending } = useStatus()
  const point = useLiveQuery(() => db.info.get('sync'))
  const [editing, setEditing] = useState<Person>()
  const [busy, setBusy] = useState(false)
  const online = phase === 'idle' && !pending
  async function act(backup: boolean) {
    setBusy(true)
    try {
      if (backup) {
        await backupNow()
        notify('已备份到家里的 Mac')
      } else await syncNow()
    } catch (e) {
      notify(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="page">
      <Top title="我的厨房" back="/" />
      <section className="paper stack">
        <h2>这部手机是谁的？</h2>
        {PEOPLE.map((id) => (
          <div className="row" key={id}>
            <button className="member" aria-pressed={me === id} onClick={() => choose(id)}>
              <Avatar id={id} size={44} />
              <strong>{k.names[id]}</strong>
              {me === id && <IconCheck size={19} />}
            </button>
            <button className="icon-btn" aria-label={`修改${k.names[id]}的昵称`} onClick={() => setEditing(id)}>
              <IconEdit size={19} />
            </button>
          </div>
        ))}
      </section>
      <section className="paper stack">
        <div className="row between">
          <h2>家里的 Mac</h2>
          <span className={`status ${online ? 'ok' : ''}`}>
            {online ? <IconCloudCheck size={18} /> : phase === 'offline' ? <IconWifiOff size={18} /> : null}
            {label}
          </span>
        </div>
        <div className="meta-lines">
          <p>
            上次同步<span>{formatTime(point?.lastSyncAt)}</span>
          </p>
          <p>
            等待同步<span>{pending} 项</span>
          </p>
          <p>
            上次备份<span>{formatTime(lastBackupAt)}</span>
          </p>
        </div>
        {message && (
          <p className="error" role="alert">
            {message}
          </p>
        )}
        <p className="hint">先存在手机上。回家连上 Wi-Fi 后，打开厨房或切回前台就会同步。Mac 每天自动备份。</p>
        <div className="row even">
          <button className="btn subtle" disabled={busy || phase === 'syncing'} onClick={() => void act(false)}>
            <IconRefresh size={18} />
            立即同步
          </button>
          <button className="btn subtle" disabled={busy || !online} onClick={() => void act(true)}>
            <IconDeviceFloppy size={18} />
            立即备份
          </button>
        </div>
      </section>
      <section className="paper">
        <details>
          <summary>
            从小红书、抖音存菜谱
            <IconChevronRight size={18} />
          </summary>
          <p>在原帖点「分享 → 复制链接」，回到厨房点「存菜谱」，把整段文字粘到来源框。也可以用截图识字。</p>
          <p>
            想从 iPhone 分享菜单直达？新建快捷指令，设为在共享表单接收文本或 URL。对输入做「URL
            编码」，把结果接在下面地址末尾，再用「打开 URL」。
          </p>
          <code>{location.origin}/recipes/new#share=</code>
          <p>平台需提供系统分享入口。此方式可能在 Safari 打开，需单独验证并同步。</p>
        </details>
      </section>
      {editing && <Rename id={editing} close={() => setEditing(undefined)} />}
    </main>
  )
}
