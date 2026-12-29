import { IconCircleCheck, IconLoader2 } from '@tabler/icons-react'
import { useEffect, useState } from 'react'
import { messageOf } from '@/lib/api'
import { db } from '@/lib/db'
import type { RecipeForm } from '@/pages/RecipeEditor'
import { showToast } from './Toast'
import { useGo } from './ui'

export function ScanTimer() {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const start = performance.now()
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <span role="timer" className="num ml-auto text-mute">
      已用 {seconds} 秒
    </span>
  )
}

/** 只由明确的点击触发。分析结果随面板关闭而丢弃。 */
export function useAnalysis<T>(pending: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<T & { model: string; elapsed: number }>()
  const clear = () => {
    setResult(undefined)
    setError('')
  }
  const run = async (work: () => Promise<T & { model: string }>) => {
    if (busy) return
    clear()
    setBusy(true)
    const start = performance.now()
    try {
      const value = await work()
      setResult({ ...value, elapsed: performance.now() - start })
      return value
    } catch (e) {
      setError(messageOf(e))
    } finally {
      setBusy(false)
    }
  }
  const status = busy ? (
    <div role="status" className="flex items-center gap-2 rounded-2xl bg-butter-soft px-3 py-3 text-[14px]">
      <IconLoader2 size={19} className="animate-spin text-tomato-deep" />
      {pending}
      <ScanTimer />
    </div>
  ) : error ? (
    <p role="alert" className="rounded-2xl bg-tomato-soft px-3 py-2.5 text-[14px] text-tomato-deep">
      {error}
    </p>
  ) : result ? (
    <div role="status" className="flex items-center gap-1.5 text-[13px] text-mute">
      <IconCircleCheck size={17} className="shrink-0 text-mint-deep" />
      <span className="[overflow-wrap:anywhere]">{result.model === 'auto' ? '自动选择模型' : result.model}</span>
      <span className="num shrink-0">
        · {result.elapsed < 1000 ? '不到 1 秒' : `${(result.elapsed / 1000).toFixed(1)} 秒`}
      </span>
    </div>
  ) : null
  return { busy, result, status, run, clear }
}

/** 人确认后才交接到本机编辑器。只新增草稿，不覆盖旧草稿，也不写菜谱或触发同步。 */
export function useAdviceEditor(onClose: () => void) {
  const go = useGo()
  const [opening, setOpening] = useState(false)
  const edit = async ({ recipe, current }: RecipeForm, isNew = false) => {
    if (opening) return
    setOpening(true)
    try {
      const id = `recipe:${recipe.id}`
      await db.transaction('rw', db.docs, db.drafts, async () => {
        if (!isNew) {
          const latest = await db.docs.get(recipe.id)
          if (!latest || latest.deleted || latest.updatedAt !== recipe.updatedAt)
            throw new Error('菜谱变了，请关闭后重新分析')
        }
        if (await db.drafts.where('id').equals(id).count()) throw new Error('这道菜还有草稿，请先处理没写完的内容')
        const data: RecipeForm = { recipe, current, fromAdvice: true }
        await db.drafts.add({ id, data, photos: [], savedAt: Date.now() })
      })
      onClose()
      go(isNew ? `/recipes/new?draft=${recipe.id}` : `/recipes/${recipe.id}/edit`)
    } catch (e) {
      setOpening(false)
      showToast(messageOf(e))
    }
  }
  return { edit, opening }
}
