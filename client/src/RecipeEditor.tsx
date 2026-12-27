import { IconBookmark, IconBookmarkFilled, IconCheck, IconPlus, IconTrash, IconX } from '@tabler/icons-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'wouter'
import type { Recipe, Source } from '../../shared/model'
import { parseShare, platformFor, PLATFORMS, splitOcr, type Platform } from '../../shared/sources'
import { api, messageOf } from './api'
import { newRecipe, newSource, parseTags, sourceTab } from './kitchen'
import { PhotoPicker, original, useDraftPhotos } from './Photos'
import type { Photo } from './db'
import { save } from './sync'
import { Modal, notify, Top } from './ui'

type Recognized = ReturnType<typeof splitOcr>
interface Scan {
  id: string
  draft?: Photo
}

function OcrReview({ scan, close, append }: { scan: Scan; close: () => void; append: (v: Recognized) => void }) {
  const [text, setText] = useState<Recognized>()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    void original(scan.id, scan.draft)
      .then(api.recognize)
      .then(({ text }) => {
        if (active) setText(splitOcr(text))
      })
      .catch((err) => {
        if (active) setError(messageOf(err))
      })
    return () => {
      active = false
    }
  }, [scan])
  return (
    <Modal title="校对截图文字" close={close}>
      {text ? (
        <>
          <p className="hint">请核对用量和火候。确认后追加到当前做法，不替换已有文字。</p>
          <label className="field">
            识别出的食材
            <textarea
              rows={4}
              value={text.ingredients}
              onChange={(e) => setText({ ...text, ingredients: e.target.value })}
            />
          </label>
          <label className="field">
            识别出的步骤
            <textarea rows={7} value={text.steps} onChange={(e) => setText({ ...text, steps: e.target.value })} />
          </label>
        </>
      ) : (
        <p role="status" className={error ? 'error' : 'hint'}>
          {error || '家里的 Mac 正在识别截图…'}
        </p>
      )}
      <div className="row end">
        <button className="btn subtle" type="button" onClick={close}>
          只留截图
        </button>
        {text && (
          <button className="btn primary" type="button" onClick={() => append(text)}>
            确认追加
          </button>
        )}
      </div>
    </Modal>
  )
}

function readIncoming() {
  // iPhone 快捷指令传入的是 URL 编码后的分享文字，放在片段里，不会发给服务端。
  const share = new URLSearchParams(window.location.hash.slice(1)).get('share') ?? ''
  const recipe = newRecipe()
  const parsed = parseShare(share)
  if (parsed) {
    recipe.name = parsed.title
    recipe.sources[0] = { ...recipe.sources[0], url: parsed.url, platform: parsed.platform }
  } else if (share) recipe.sources[0].url = share
  return recipe
}

export function RecipeEditor({ recipe }: { recipe?: Recipe }) {
  const [, navigate] = useLocation()
  const [dish, setDish] = useState(() => recipe ?? readIncoming())
  const [tags, setTags] = useState(dish.tags.join('、'))
  const [current, select] = useState(0)
  const [scan, setScan] = useState<Scan>()
  const [saving, setSaving] = useState(false)
  const drafts = useDraftPhotos()
  const source = dish.sources[current]
  const back = recipe ? `/recipes/${recipe.id}` : '/'
  const busy = saving || drafts.busy

  function patch(change: Partial<Recipe>) {
    setDish((r) => ({ ...r, ...change }))
  }
  function changeSource(change: Partial<Source>, title?: string) {
    setDish((r) => ({
      ...r,
      name: !r.name.trim() && title ? title : r.name,
      sources: r.sources.map((s) => (s.id === source.id ? { ...s, ...change } : s)),
    }))
  }
  function receive(value: string) {
    const result = parseShare(value)
    if (result) changeSource({ url: result.url, platform: result.platform }, result.title)
    else changeSource({ url: value })
  }
  function choosePlatform(platform: Platform) {
    if (platform === source.platform) return
    if (source.url && !window.confirm('切换平台会清空这条来源的链接，继续吗？')) return
    changeSource({ platform, url: '' })
  }
  function addSource() {
    select(dish.sources.length)
    patch({ sources: [...dish.sources, newSource()] })
  }
  function removeSource() {
    if (!window.confirm('移除这个来源的做法和截图？以前的做饭记录仍会保留。')) return
    patch({ sources: dish.sources.filter((s) => s.id !== source.id) })
    select(Math.max(0, current - 1))
  }
  function append(value: Recognized) {
    const join = (old: string, addition: string) => [old, addition.trim()].filter(Boolean).join('\n')
    changeSource({ ingredients: join(source.ingredients, value.ingredients), steps: join(source.steps, value.steps) })
    setScan(undefined)
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const invalid = dish.sources.findIndex((s) => s.url && platformFor(s.url) !== s.platform)
    if (invalid !== -1) {
      select(invalid)
      return notify('请检查小红书或抖音链接，或清空分享文字')
    }
    setSaving(true)
    try {
      await save([{ ...dish, tags: parseTags(tags) }], drafts.images)
      navigate(`/recipes/${dish.id}`, { replace: true })
      notify('菜谱已保存')
    } catch (error) {
      notify(messageOf(error))
      setSaving(false)
    }
  }
  async function remove() {
    if (!window.confirm(`删除菜谱「${dish.name}」？历史餐桌仍保留当天的做法和照片。`)) return
    try {
      await save([{ ...dish, deleted: 1 }])
      navigate('/', { replace: true })
    } catch (error) {
      notify(messageOf(error))
    }
  }

  return (
    <form onSubmit={submit} className="page editor">
      <Top title={recipe ? '编辑菜谱' : '存菜谱'} back={back}>
        <button className="btn primary small" disabled={busy} type="submit">
          <IconCheck size={18} />
          保存
        </button>
      </Top>
      <section className="paper stack">
        <div className="row name-line">
          <input
            className="dish-name"
            aria-label="菜名"
            placeholder="菜名"
            required
            maxLength={80}
            value={dish.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
          <button
            type="button"
            className={`btn small want ${dish.wanted ? 'on' : ''}`}
            aria-pressed={dish.wanted}
            onClick={() => patch({ wanted: !dish.wanted })}
          >
            {dish.wanted ? <IconBookmarkFilled size={18} /> : <IconBookmark size={18} />}想做
          </button>
        </div>
        <PhotoPicker label="添加菜品照片" ids={dish.photos} drafts={drafts} onChange={(photos) => patch({ photos })} />
        <label className="field">
          标签
          <input placeholder="快手菜、下饭菜、两人份" value={tags} onChange={(e) => setTags(e.target.value)} />
        </label>
      </section>
      <section className="paper stack">
        <div className="row between">
          <h2>来源与做法</h2>
          <button type="button" className="text-btn" onClick={addSource} disabled={busy}>
            <IconPlus size={17} />
            添加来源
          </button>
        </div>
        {dish.sources.length > 1 && (
          <div className="chips wrap">
            {dish.sources.map((s, i) => (
              <button
                type="button"
                className="chip"
                aria-pressed={current === i}
                disabled={busy}
                key={s.id}
                onClick={() => select(i)}
              >
                {sourceTab(s, dish.sources)}
              </button>
            ))}
          </div>
        )}
        <div className="link-field">
          <textarea
            rows={2}
            aria-label="原始分享文案或链接"
            value={source.url}
            onChange={(e) => receive(e.target.value)}
            placeholder="粘贴小红书、抖音分享文案或链接，自动匹配平台"
            spellCheck={false}
            autoCapitalize="off"
          />
          {source.url && (
            <button type="button" aria-label="清空链接" onClick={() => changeSource({ url: '' })}>
              <IconX size={17} />
            </button>
          )}
        </div>
        <div className="segments">
          {(Object.keys(PLATFORMS) as Platform[]).map((p) => (
            <button key={p} type="button" aria-pressed={p === source.platform} onClick={() => choosePlatform(p)}>
              {PLATFORMS[p]}
            </button>
          ))}
        </div>
        <input
          aria-label="作者或版本名"
          placeholder="作者或版本名，如妈妈的做法（选填）"
          value={source.label}
          onChange={(e) => changeSource({ label: e.target.value })}
          maxLength={80}
        />
        <PhotoPicker
          label="从截图识别食材和步骤"
          ids={source.screens}
          drafts={drafts}
          onChange={(screens) => changeSource({ screens })}
          recognize={(id, draft) => setScan({ id, draft })}
        />
        <label className="field">
          食材与用量
          <textarea
            rows={4}
            value={source.ingredients}
            onChange={(e) => changeSource({ ingredients: e.target.value })}
            placeholder={'番茄 2 个\n鸡蛋 3 个'}
          />
        </label>
        <label className="field">
          做法步骤
          <textarea
            rows={6}
            value={source.steps}
            onChange={(e) => changeSource({ steps: e.target.value })}
            placeholder="写下顺序、火候和调味，每行一步"
          />
        </label>
        {dish.sources.length > 1 && (
          <button disabled={busy} type="button" className="text-btn danger" onClick={removeSource}>
            移除这个来源
          </button>
        )}
      </section>
      <button disabled={busy} type="submit" className="btn primary wide">
        {saving ? '保存中…' : '保存菜谱'}
      </button>
      {recipe && (
        <button type="button" disabled={busy} className="delete-action" onClick={remove}>
          <IconTrash size={18} />
          删除菜谱
        </button>
      )}
      {scan && <OcrReview scan={scan} close={() => setScan(undefined)} append={append} />}
    </form>
  )
}
