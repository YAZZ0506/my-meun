// 正在走的计时，浮在页面底部；到点了会响、会晃
import { IconPlayerPauseFilled, IconPlayerPlayFilled, IconX } from '@tabler/icons-react'
import { useState } from 'react'
import { Icon } from '@/art/Art'
import { clock } from '@/lib/cooktext'
import { cx } from '@/lib/cx'
import { extendTimer, pauseTimer, secondsLeft, stopTimer, type Timer, useTimers } from '@/lib/timers'
import { Sheet } from './Sheet'
import { useGo } from './ui'

/** 到点之后显示超了多久 */
const face = (t: Timer, now: number) => {
  const left = secondsLeft(t, now)
  return left > 0 ? clock(left) : left > -5 ? '到点啦' : `超了 ${clock(-left)}`
}

function Row({ timer, now, onOpen }: { timer: Timer; now: number; onOpen: () => void }) {
  const left = secondsLeft(timer, now)
  const due = left <= 0
  return (
    <div className={cx('card relative overflow-hidden px-4 py-3', due && '!bg-tomato-soft')}>
      {!due && (
        <span
          className="absolute inset-y-0 left-0 bg-butter-soft"
          style={{ width: `${Math.min(100, (1 - left / timer.seconds) * 100)}%` }}
        />
      )}
      <div className="relative flex items-center gap-3">
        <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
          <span className="block truncate text-[14px] text-mute">
            {timer.label} · {timer.detail}
          </span>
          <span className="num block text-[28px] leading-tight font-semibold">{face(timer, now)}</span>
        </button>
        <button type="button" className="btn btn-small" onClick={() => extendTimer(timer.id)}>
          +1 分钟
        </button>
        {!due && (
          <button
            type="button"
            aria-label={timer.endsAt === null ? '继续' : '暂停'}
            onClick={() => pauseTimer(timer.id)}
            className="press flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-ink bg-white"
          >
            {timer.endsAt === null ? <IconPlayerPlayFilled size={17} /> : <IconPlayerPauseFilled size={17} />}
          </button>
        )}
        <button
          type="button"
          aria-label="停掉这个计时"
          onClick={() => stopTimer(timer.id)}
          className="press flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-ink bg-white"
        >
          <IconX size={18} />
        </button>
      </div>
    </div>
  )
}

export function TimerPills({ className }: { className?: string }) {
  const { timers, now } = useTimers()
  const [open, setOpen] = useState(false)
  const go = useGo()
  if (!timers.length) return null
  return (
    <>
      <div className={cx('strip gap-2', className)}>
        {timers.map((t) => {
          const due = secondsLeft(t, now) <= 0
          return (
            <button
              type="button"
              key={t.id}
              onClick={() => (due ? stopTimer(t.id) : setOpen(true))}
              className={cx(
                'press pointer-events-auto flex h-11 shrink-0 items-center gap-2 rounded-full border-[1.5px] border-ink py-1 pr-4 pl-2 text-[14px] shadow-[0_2px_0_#4a3b33]',
                due ? 'anim-ring bg-tomato' : 'bg-white',
              )}
            >
              <Icon name="pot" size={27} />
              <span className="max-w-24 truncate">{t.label}</span>
              <span className="num font-semibold">{t.endsAt === null && !due ? '暂停' : face(t, now)}</span>
              {due && <span className="text-[13px]">点我停下</span>}
            </button>
          )
        })}
      </div>
      {open && (
        <Sheet title="计时" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-2.5">
            {timers.map((t) => (
              <Row
                key={t.id}
                timer={t}
                now={now}
                onOpen={() => {
                  setOpen(false)
                  go(t.href)
                }}
              />
            ))}
          </div>
        </Sheet>
      )}
    </>
  )
}

export function TimerDock({ raised }: { raised: boolean }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 mx-auto max-w-[560px] px-4"
      style={{ bottom: `calc(${raised ? 82 : 78}px + env(safe-area-inset-bottom))` }}
    >
      <TimerPills className="justify-start py-1" />
    </div>
  )
}
