import { randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import type { Config } from './config.ts'
import { getMeta } from './store.ts'

export function expiredBackups(files: string[]) {
  const older = files
    .filter((file) => /^kitchen-\d{8}-\d{9}\.db$/.test(file))
    .sort()
    .reverse()
    .slice(30)
  const months = new Set<string>()
  return older.filter((file) => {
    const month = file.slice(8, 14)
    if (months.has(month) || months.size >= 12) return true
    months.add(month)
    return false
  })
}

export function kitchenBackups(db: DatabaseSync, cfg: Config) {
  const last = () => Number(getMeta(db, 'lastBackupAt') ?? 0)
  let current: Promise<number> | undefined

  async function snapshot() {
    const dir = join(cfg.backupDir, 'db')
    await mkdir(dir, { recursive: true })
    const stamp = new Date()
      .toISOString()
      .replace(/[-:.Z]/g, '')
      .replace('T', '-')
    const tmp = join(dir, `${randomUUID()}.tmp`)
    try {
      await backup(db, tmp)
      const copy = new DatabaseSync(tmp)
      try {
        // 恢复后用新的同步身份；两部手机重新核对记录，不从旧游标接着拉。
        copy.exec("delete from meta where key = 'serverId'; delete from devices;")
      } finally {
        copy.close()
      }
      await rename(tmp, join(dir, `kitchen-${stamp}.db`))
    } finally {
      await rm(tmp, { force: true })
    }
    const photos = join(cfg.dataDir, 'photos')
    if (existsSync(photos)) {
      await cp(photos, join(cfg.backupDir, 'photos'), { recursive: true, force: false, errorOnExist: false })
    }
    for (const file of expiredBackups(await readdir(dir))) await rm(join(dir, file))
    const now = Date.now()
    db.prepare("insert or replace into meta values ('lastBackupAt', ?)").run(String(now))
    return now
  }

  function run() {
    return (current ??= snapshot().finally(() => {
      current = undefined
    }))
  }

  function schedule() {
    const check = () => {
      if (Date.now() - last() > 86400_000) void run().catch((e) => console.error('厨房备份失败', e))
    }
    const first = setTimeout(check, 60_000)
    const timer = setInterval(check, 3600_000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  }

  return { last, run, schedule }
}
