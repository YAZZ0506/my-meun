// 插画的 React 外壳。内容都是仓库里自己写的 SVG 字符串，不含任何用户输入。
import { memo } from 'react'
import type { Course } from '@shared/model'
import { coverSvg } from './cover'
import { type IconKey, iconSvg } from './icons'
import { type AvatarId, hatSvg, headSvg, type Mood } from './mascot'
import { basketScene, bookScene, drawScene, kitchenScene, menuScene, peekScene, tableScene, type Duo } from './scenes'

const html = (svg: string) => ({ dangerouslySetInnerHTML: { __html: svg } })

export const Icon = memo(function Icon({
  name,
  size = 24,
  className,
}: {
  name: IconKey
  size?: number
  className?: string
}) {
  // 放大时线条别跟着变粗，和旁边的插画保持一样的笔触
  const stroke = size > 60 ? (2.2 * 60) / size : 2.2
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className ? `shrink-0 ${className}` : 'shrink-0'}
      {...html(iconSvg(name, stroke))}
    />
  )
})

export const Mascot = memo(function Mascot({
  avatar,
  size = 40,
  mood = 'happy',
  hat = false,
  className = '',
  title,
}: {
  avatar: AvatarId
  size?: number
  mood?: Mood
  hat?: boolean
  className?: string
  title?: string
}) {
  // 戴帽子时画面往上多留一截，头的大小不变
  const top = hat ? -9 : 0
  const height = 64 - top
  return (
    <svg
      width={size}
      height={(size * height) / 64}
      viewBox={`0 ${top} 64 ${height}`}
      className={`shrink-0 ${className}`}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      {...html(headSvg(avatar, mood) + (hat ? hatSvg() : ''))}
    />
  )
})

const SCENES = { kitchen: kitchenScene, table: tableScene, book: bookScene, basket: basketScene, menu: menuScene }

export const Scene = memo(function Scene({
  name,
  duo,
  className = '',
}: {
  name: keyof typeof SCENES
  duo: Duo
  className?: string
}) {
  return (
    <div className={`[&>svg]:block [&>svg]:h-auto [&>svg]:w-full ${className}`} {...html(SCENES[name](duo, name))} />
  )
})

export const DrawScene = memo(function DrawScene({
  duo,
  shaking,
  className = '',
}: {
  duo: Duo
  shaking: boolean
  className?: string
}) {
  return (
    <div
      className={`[&>svg]:block [&>svg]:h-auto [&>svg]:w-full ${shaking ? '[&_.lid]:animate-[shake_.5s_ease_infinite]' : ''} ${className}`}
      {...html(drawScene(duo, shaking ? 'wow' : 'happy'))}
    />
  )
})

/** 扒着桌沿的两只：桌沿在这张图从上往下 66/76 的位置 */
export const Peek = memo(function Peek({
  duo,
  mood,
  hat = true,
  width = 136,
  className = '',
}: {
  duo: Duo
  mood?: Mood
  hat?: boolean
  width?: number
  className?: string
}) {
  return (
    <div
      className={`[&>svg]:block [&>svg]:h-auto [&>svg]:w-full ${className}`}
      style={{ width, marginBottom: (-10 * width) / 136 }}
      {...html(peekScene(duo, mood, hat))}
    />
  )
})

export const DishArt = memo(function DishArt({
  name,
  icons,
  course,
  className = '',
}: {
  name: string
  icons: IconKey[]
  course: Course
  className?: string
}) {
  return (
    <span
      className={`block h-full w-full [&>svg]:block [&>svg]:h-full [&>svg]:w-full ${className}`}
      {...html(coverSvg(name, icons, course))}
    />
  )
})
