import { IconCamera, IconChevronDown, IconChevronRight } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import type { Ideas } from '@shared/advice'
import { Icon } from '@/art/Art'
import { api } from '@/lib/api'
import { minutesText } from '@/lib/cooktext'
import { iconFor } from '@/lib/foods'
import { compareFoods, fridgeMatches, ideaRecipe, pantry } from '@/lib/fridge'
import { sourceTab } from '@/lib/kitchen'
import { importPhoto } from '@/lib/photos'
import { useAdviceEditor, useAnalysis } from './Analysis'
import { PhotoInput } from './photos'
import { Sheet } from './Sheet'
import { DishCover, Segmented, useGo, useHome } from './ui'

function Needed({ missing }: { missing: string[] }) {
  return missing.length ? (
    <p className="text-[14px] text-tomato-deep">
      还差 {missing.length} 样：{missing.join('、')}
    </p>
  ) : (
    <p className="text-[14px] font-medium text-mint-deep">食材都对上了</p>
  )
}

function Matches({ foods, onBack, onClose }: { foods: string[]; onBack: () => void; onClose: () => void }) {
  const { k } = useHome()
  const go = useGo()
  const [tab, setTab] = useState<'saved' | 'ideas'>('saved')
  const have = useMemo(() => new Set(foods), [foods])
  const matches = useMemo(() => fridgeMatches(k, have), [k, have])
  const { busy, result, run, status } = useAnalysis<Ideas>('正在搭配新做法')
  const { opening, edit } = useAdviceEditor(onClose)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 pt-1.5 text-[15px]">{foods.join('、')}</p>
        <button type="button" className="btn btn-small" disabled={busy} onClick={onBack}>
          改食材
        </button>
      </div>
      <Segmented
        label="找做法"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'saved', label: `已有做法 · ${matches.length}` },
          { value: 'ideas', label: '试试新菜' },
        ]}
      />
      {tab === 'saved' ? (
        <>
          <p className="text-[14px] text-mute">在手机上按食材名匹配，清水不计，份量和新鲜度还要自己核对。</p>
          {matches.length ? (
            <ul className="card rows overflow-hidden">
              {matches.map(({ recipe, source, used, missing }) => (
                <li key={`${recipe.id}:${source.id}`}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 p-3 text-left hover:bg-butter-soft"
                    onClick={() => {
                      onClose()
                      go(`/recipes/${recipe.id}?source=${source.id}`)
                    }}
                  >
                    <span className="frame h-16 w-16 shrink-0">
                      <DishCover recipe={recipe} />
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="font-semibold">{recipe.name}</p>
                      {recipe.sources.length > 1 && (
                        <p className="text-[13px] text-mute">{sourceTab(source, recipe.sources)}</p>
                      )}
                      <p className="text-[14px] text-mute">用到：{used.join('、')}</p>
                      <Needed missing={missing} />
                    </div>
                    <IconChevronRight size={18} className="shrink-0 text-mute" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl bg-butter-soft px-4 py-4 text-[15px]">
              还没存过用这些食材的做法。可以点「试试新菜」，看看再补一两样能做什么。
            </p>
          )}
        </>
      ) : (
        <>
          <p className="text-[14px] leading-relaxed text-mute">
            只把核对过的食材名发给 Cursor，搭配两人份新菜。除了清水，每道最多再补两样，含油盐调料。
          </p>
          {status}
          {!result ? (
            <button
              type="button"
              className="btn btn-main"
              disabled={busy}
              onClick={() => void run(() => api.ideas(foods))}
            >
              {busy ? '搭配中…' : '推荐新做法'}
            </button>
          ) : !result.ideas.length ? (
            <p className="rounded-2xl bg-butter-soft p-4">没有合适的搭配，试试补上家里的调料。</p>
          ) : (
            result.ideas.map((idea, i) => (
              <details key={i} className="card group px-3.5">
                <summary className="flex cursor-pointer items-center gap-2 py-3 [&::-webkit-details-marker]:hidden">
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="font-semibold">
                      {idea.name} <span className="text-[13px] font-normal text-mute">{minutesText(idea.minutes)}</span>
                    </h3>
                    <Needed missing={compareFoods(k, have, idea.ingredients).missing} />
                  </div>
                  <IconChevronDown size={20} className="shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="rounded-xl bg-mint-soft px-3 py-2.5 text-[14px] leading-relaxed">
                  {idea.ingredients.map((f) => `${f.name} ${f.amount}`).join('、')}
                </p>
                <ol className="my-3 list-decimal space-y-2 pl-5 text-[15px] marker:font-semibold marker:text-tomato-deep [overflow-wrap:anywhere]">
                  {idea.steps.map((step, n) => (
                    <li key={n}>{step}</li>
                  ))}
                </ol>
                <button
                  type="button"
                  className="btn btn-butter mb-3 w-full"
                  disabled={opening}
                  onClick={() => void edit(ideaRecipe(idea), true)}
                >
                  选这份，去编辑新菜谱
                </button>
              </details>
            ))
          )}
        </>
      )}
    </div>
  )
}

export function FridgeSheet({ onClose }: { onClose: () => void }) {
  const { k } = useHome()
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [text, setText] = useState('')
  const [confirmed, setConfirmed] = useState<string[]>()
  const scan = useAnalysis<{ foods: string[] }>('正在认食材')
  const foods = pantry(k, text)
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const recognize = async (photo: File) => {
    const result = await scan.run(async () => api.fridge((await importPhoto(photo)).full!))
    if (result?.foods.length) setText(pantry(k, [text, ...result.foods].join('、')).join('、'))
  }

  return (
    <Sheet
      title="冰箱剩菜挑战"
      onClose={onClose}
      footer={
        !confirmed && (
          <button
            type="button"
            className="btn btn-main w-full"
            disabled={!foods.length || scan.busy}
            onClick={() => setConfirmed(foods)}
          >
            {foods.length ? `用这 ${foods.length} 样找菜谱` : '先确认手头的食材'}
          </button>
        )
      }
    >
      {confirmed ? (
        <Matches foods={confirmed} onBack={() => setConfirmed(undefined)} onClose={onClose} />
      ) : (
        <div className="flex flex-col gap-4">
          <PhotoInput
            label="选择冰箱照片"
            multiple={false}
            disabled={scan.busy}
            className="card press gingham flex min-h-36 flex-col items-center justify-center gap-2 py-4"
            onPick={([photo]) => {
              setFile(photo)
              scan.clear()
            }}
          >
            {preview ? (
              <img src={preview} className="h-36 max-w-full rounded-xl object-contain" alt="要识别的冰箱照片" />
            ) : (
              <Icon name="fridge" size={78} />
            )}
            <span className="btn btn-small">
              <IconCamera size={18} />
              {file ? '换一张' : '拍照或选一张'}
            </span>
          </PhotoInput>
          <p className="text-[14px] leading-relaxed text-mute">
            点「识别照片」才会把这张图发给 Cursor，不存进厨房相册。也可以直接写食材。
          </p>
          {file && !scan.result && (
            <button type="button" disabled={scan.busy} className="btn btn-butter" onClick={() => void recognize(file)}>
              {scan.busy ? '识别中…' : '识别照片'}
            </button>
          )}
          {scan.status}
          {scan.result && !scan.result.foods.length && (
            <p className="text-[14px] text-tomato-deep">没看清食材，可以换张照片或手动填。</p>
          )}
          <label className="block">
            <span className="mb-2 block font-semibold">手头的食材</span>
            <textarea
              className="field min-h-20"
              aria-label="手头的食材"
              placeholder="番茄、鸡蛋、葱、盐、油"
              disabled={scan.busy}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <p className="-mt-2 text-[13px] text-mute">用逗号或换行分开。识别有误可以直接改，别忘了常用调料。</p>
          <div className="flex flex-wrap gap-2 empty:hidden">
            {foods.map((name) => (
              <span
                key={name}
                className="flex max-w-full items-center gap-1 rounded-xl bg-mint-soft py-1 pr-2.5 pl-1.5 text-[14px] [overflow-wrap:anywhere]"
              >
                <Icon name={iconFor(name, k.foodByName.get(name))} size={23} />
                {name}
              </span>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  )
}
