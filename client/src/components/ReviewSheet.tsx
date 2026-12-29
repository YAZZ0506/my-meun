import { useState } from 'react'
import type { Review, ReviewRequest } from '@shared/advice'
import type { Recipe, Source } from '@shared/model'
import { api } from '@/lib/api'
import { cx } from '@/lib/cx'
import { shortDate, sourceTab } from '@/lib/kitchen'
import { describeChange, feedbackFor, methodText, revisedRecipe } from '@/lib/review'
import { useAdviceEditor, useAnalysis } from './Analysis'
import { Sheet } from './Sheet'
import { DishCover, Face, Segmented, useHome } from './ui'

export interface ReviewTarget {
  recipe: Recipe
  source: Source
  task: ReviewRequest['task']
}

const colors = {
  问题: 'bg-tomato-soft text-tomato-deep',
  待核对: 'bg-butter-soft text-ink',
  建议: 'bg-mint-soft text-mint-deep',
}

export function ReviewSheet({ recipe, source, task, onClose }: ReviewTarget & { onClose: () => void }) {
  const { k } = useHome()
  const taste = task === 'taste'
  const [history] = useState(() => (taste ? feedbackFor(k, recipe, source) : []))
  const [excluded, setExcluded] = useState<number[]>([])
  const [picked, setPicked] = useState<number[]>([])
  const [target, setTarget] = useState<'current' | 'copy'>(taste ? 'copy' : 'current')
  const { result, busy, run, status } = useAnalysis<Review>(taste ? '正在对照下厨记录' : '正在核对做法')
  const { edit, opening } = useAdviceEditor(onClose)
  const stale = k.recipes.get(recipe.id)?.updatedAt !== recipe.updatedAt
  const count = history.length - excluded.length
  const hasText = source.ingredients.length || source.steps.some((s) => s.text.trim()) || source.tips
  const canAnalyze = taste ? count > 0 : !!hasText
  const canPick = result?.suggestions.some((s) => s.change)
  const explain = (text: string) => text.replace(/m-miao|m-wang/g, (id) => k.names[id as keyof typeof k.names])
  const start = () => {
    const current = { name: recipe.name, method: methodText(source) }
    const input: ReviewRequest = taste
      ? { ...current, task: 'taste', history: history.filter((_, i) => !excluded.includes(i)).map((h) => h.feedback) }
      : { ...current, task: 'check' }
    void run(() => api.review(input))
  }
  const confirm = () => {
    if (!result || stale || !picked.length) return
    const changes = result.suggestions.flatMap((s, i) => (picked.includes(i) && s.change ? [s.change] : []))
    void edit(revisedRecipe(recipe, source, changes, target === 'copy'))
  }
  return (
    <Sheet
      title={taste ? '口味分析' : '菜谱体检'}
      onClose={onClose}
      footer={
        stale ? (
          <p role="alert" className="pb-1 text-center text-tomato-deep">
            菜谱变了，请关闭后重新分析
          </p>
        ) : result && canPick ? (
          <div className="flex flex-col gap-2.5">
            <Segmented
              label="建议带入哪一版"
              value={target}
              onChange={setTarget}
              options={[
                { value: 'current', label: '改当前做法' },
                { value: 'copy', label: '另存家庭版' },
              ]}
            />
            <button type="button" className="btn btn-main" disabled={!picked.length || opening} onClick={confirm}>
              {picked.length ? `确认 ${picked.length} 条，去编辑` : '勾选想用的建议'}
            </button>
          </div>
        ) : result || (taste ? !history.length : !hasText) ? (
          <button type="button" className="btn w-full" onClick={onClose}>
            知道了
          </button>
        ) : (
          <button type="button" className="btn btn-main w-full" disabled={!canAnalyze || busy} onClick={start}>
            {busy ? '分析中…' : taste ? `分析选中的 ${count} 次反馈` : '开始体检'}
          </button>
        )
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center gap-3">
          <div className="frame h-14 w-14 shrink-0">
            <DishCover recipe={recipe} />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-[17px] font-semibold">{recipe.name}</h3>
            <p className="truncate text-[14px] text-mute">
              {sourceTab(source, recipe.sources)} · 原方 {source.servings} 人份
            </p>
            {result && status}
          </div>
        </div>
        {!result && status}
        {!result &&
          !busy &&
          (taste ? (
            history.length ? (
              <>
                <p className="text-[14px] leading-relaxed text-mute">
                  只把这版做法和勾选的下厨记录、评分与短评发给 Cursor，不附昵称和照片。
                </p>
                <div className="card rows">
                  {history.map(({ at, feedback }, i) => (
                    <label key={i} className="flex cursor-pointer items-start gap-3 p-3 text-[14px]">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-5 w-5 shrink-0 accent-mint-deep"
                        aria-label={`包含第 ${i + 1} 次反馈`}
                        checked={!excluded.includes(i)}
                        onChange={(e) =>
                          setExcluded(e.target.checked ? excluded.filter((n) => n !== i) : [...excluded, i])
                        }
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="font-semibold">
                          {shortDate(at)} · {feedback.method.servings} 人份
                        </p>
                        {feedback.tastes.map((t) => (
                          <div key={t.person} className="flex items-start gap-1.5">
                            <Face id={t.person} size={22} />
                            <p>
                              {k.names[t.person]}
                              {t.score ? ` · ${t.score} 分` : ''}
                              {t.text && `：${t.text}`}
                            </p>
                          </div>
                        ))}
                        {feedback.extra && <p>这次：{feedback.extra}</p>}
                        {feedback.nextTime && <p>下次：{feedback.nextTime}</p>}
                      </div>
                    </label>
                  ))}
                </div>
              </>
            ) : (
              <p className="rounded-2xl bg-butter-soft p-4 text-[15px] leading-relaxed">
                这版做法还没有反馈。记一顿时给这道菜打分、写短评或留一句「下次记得」，就能分析你们的口味了。
              </p>
            )
          ) : (
            <p className="rounded-2xl bg-butter-soft p-4 text-[15px] leading-relaxed">
              {hasText
                ? '检查用量、食材遗漏、步骤和时间是否合理。只把菜名和当前做法的文字发给 Cursor，不含照片和下厨记录。'
                : '这版还没有文字做法。先写上食材或步骤，再来体检。'}
            </p>
          ))}
        {result && (
          <>
            <p className="rounded-2xl bg-mint-soft px-4 py-3 text-[15px] leading-relaxed whitespace-pre-wrap">
              {explain(result.summary)}
            </p>
            {canPick && (
              <p className="text-[13px] text-mute">只编辑勾选的内容，点「存好」才生效。另存家庭版会保留原方。</p>
            )}
            {result.suggestions.map(({ kind, reason, change }, i) => {
              const diff = change && describeChange(source, change)
              const checked = picked.includes(i)
              return (
                <label
                  key={i}
                  className={cx(
                    'card block p-3.5 text-[15px]',
                    diff && 'cursor-pointer hover:border-mint-deep',
                    checked && '!border-mint-deep ring-2 ring-mint',
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className={cx('rounded-lg px-2 py-1 text-[13px] font-semibold', colors[kind])}>{kind}</span>
                    <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">{diff?.label}</span>
                    {diff && (
                      <input
                        type="checkbox"
                        className="h-5 w-5 shrink-0 accent-mint-deep"
                        aria-label={`采纳${diff.label}`}
                        checked={checked}
                        onChange={() => setPicked(checked ? picked.filter((n) => n !== i) : [...picked, i])}
                      />
                    )}
                  </div>
                  <p className="mt-2 leading-relaxed">{explain(reason)}</p>
                  {diff && (
                    <div className="mt-2.5 space-y-1 border-t border-dashed border-dash pt-2 text-[14px] whitespace-pre-wrap">
                      <p className="text-mute">原来：{diff.before || '没写'}</p>
                      <p className="font-medium text-mint-deep">改为：{diff.after}</p>
                    </div>
                  )}
                </label>
              )
            })}
          </>
        )}
      </div>
    </Sheet>
  )
}
