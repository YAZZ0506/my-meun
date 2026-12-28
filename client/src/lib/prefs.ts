// 只跟这部手机有关的小设置，存在 localStorage
import { useSyncExternalStore } from 'react'
import { PEOPLE, type Person } from '@shared/model'

const KEY = 'miaowang-kitchen'
const listeners = new Set<() => void>()

function read<T>(name: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(`${KEY}.${name}`)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}
function write(name: string, value: unknown) {
  localStorage.setItem(`${KEY}.${name}`, JSON.stringify(value))
}

const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

/** 第一版把身份直接存成文字，没有引号 */
function readMe(): Person | null {
  const raw = localStorage.getItem(`${KEY}.me`)?.replaceAll('"', '')
  return PEOPLE.find((p) => p === raw) ?? null
}
export function setMe(id: Person) {
  localStorage.setItem(`${KEY}.me`, id)
  listeners.forEach((fn) => fn())
}
export const useMe = () => useSyncExternalStore(subscribe, readMe)

const cache = new Map<string, unknown>()
export function getPref<T>(name: string, fallback: T): T {
  if (!cache.has(name)) cache.set(name, read(name, fallback))
  return cache.get(name) as T
}
export function setPref(name: string, value: unknown) {
  cache.set(name, value)
  write(name, value)
  listeners.forEach((fn) => fn())
}
export function usePref<T>(name: string, fallback: T): [T, (value: T) => void] {
  const value = useSyncExternalStore(subscribe, () => getPref(name, fallback))
  return [value, (next) => setPref(name, next)]
}
