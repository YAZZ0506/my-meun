import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'

// 端口不能隔离 Cookie。和账本在同一个 .local 主机上时必须使用独立的名字。
const COOKIE = 'mw_kitchen_device'
const MAX_DEVICES = 2
const digest = (value: string) => createHash('sha256').update(value).digest('hex')
const lifetime = 365 * 86400

export function kitchenAuth(db: DatabaseSync, code: string, trustProxy = false) {
  function issue(c: Context, token: string) {
    const https =
      new URL(c.req.url).protocol === 'https:' || (trustProxy && c.req.header('x-forwarded-proto') === 'https')
    setCookie(c, COOKIE, token, { path: '/api', sameSite: 'Lax', httpOnly: true, secure: https, maxAge: lifetime })
  }
  function addressOf(c: Context) {
    const forwarded = trustProxy && c.req.header('x-forwarded-for')?.split(',')[0].trim()
    return forwarded || (c.env ? (getConnInfo(c).remote.address ?? 'local') : 'local')
  }
  const expected = digest(`kitchen:${code}`)
  const failures = new Map<string, number[]>()
  const lookup = db.prepare('select last_seen from devices where token_hash = ? and code_hash = ?')
  // 用同一条 SQLite 写语句检查名额并登记，两个请求不能同时拿走最后一个名额。
  const register = db.prepare(`
    insert into devices (token_hash, code_hash, last_seen)
    select ?, ?, ? where (select count(*) from devices where code_hash = ? and last_seen >= ?) < ?
  `)

  function unlocked(c: Context) {
    const token = getCookie(c, COOKIE)
    if (!token) return false
    const hash = digest(token)
    const device = lookup.get(hash, expected)
    if (!device) return false
    const age = Date.now() - Number(device.last_seen)
    if (age > lifetime * 1000) return false
    if (age > 3600_000) {
      db.prepare('update devices set last_seen = ? where token_hash = ?').run(Date.now(), hash)
      issue(c, token)
    }
    return true
  }

  function unlock(c: Context, value: string) {
    const address = addressOf(c)
    const now = Date.now()
    const recent = (failures.get(address) ?? []).filter((t) => now - t < 15 * 60_000)
    if (recent.length >= 8) return c.json({ error: '尝试次数太多，请 15 分钟后再试' }, 429)
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(digest(`kitchen:${value.trim()}`)))) {
      failures.set(address, [...recent, now])
      return c.json({ error: '家庭口令不对，请重新输入' }, 401)
    }
    failures.delete(address)
    if (unlocked(c)) return c.json({ ok: true })
    const token = randomBytes(32).toString('base64url')
    const { changes } = register.run(digest(token), expected, now, expected, now - lifetime * 1000, MAX_DEVICES)
    if (!changes) return c.json({ error: `已登记 ${MAX_DEVICES} 台设备，换机请先在服务器解除旧设备授权` }, 403)
    issue(c, token)
    return c.json({ ok: true })
  }

  return { unlocked, unlock }
}
