import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { BATCH_SIZE, type KitchenDoc, type Pull, type Push } from '../shared/model.ts'
import { upgradeDoc } from '../shared/upgrade.ts'

export function openDb(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`
    pragma journal_mode = wal;
    pragma busy_timeout = 5000;
    create table if not exists records (
      id text primary key, updated_at integer not null, version integer unique not null, data text not null
    );
    create table if not exists devices (
      token_hash text primary key, code_hash text not null, last_seen integer not null
    );
    create table if not exists meta (key text primary key, value text not null);
  `)
  db.prepare("insert or ignore into meta values ('serverId', ?)").run(randomUUID())
  return db
}

export function getMeta(db: DatabaseSync, key: string): string | undefined {
  return (db.prepare('select value from meta where key = ?').get(key) as { value: string } | undefined)?.value
}

interface Row {
  data: string
  version: number
  updated_at: number
}

/** 库里可能还有第一版存下的菜谱，读出来时补成新格式；下次有人改它时自然存成新的 */
const parse = (data: string) => upgradeDoc(JSON.parse(data))

/** 每个文档以最后修改时间合并；即便对方的版本早已拉过，也把冲突胜出的版本带回去。 */
export function sync(db: DatabaseSync, input: Push): Pull {
  const serverId = getMeta(db, 'serverId')!
  let version = Number(db.prepare('select max(version) as v from records').get()!.v ?? 0)
  if ((input.serverId !== null && input.serverId !== serverId) || input.since > version) {
    return { serverId, cursor: 0, changes: [], more: false, reset: true }
  }

  const read = db.prepare('select data, version, updated_at from records where id = ?')
  const write = db.prepare(
    `insert into records (id, updated_at, version, data) values (?, ?, ?, ?)
     on conflict(id) do update set updated_at = excluded.updated_at, version = excluded.version, data = excluded.data`,
  )
  const result = new Map<string, KitchenDoc>()
  db.exec('begin immediate')
  try {
    for (const change of input.changes) {
      const current = read.get(change.id) as Row | undefined
      if (current && current.updated_at >= change.updatedAt) {
        result.set(change.id, parse(current.data))
      } else {
        write.run(change.id, change.updatedAt, ++version, JSON.stringify(change))
      }
    }
    db.exec('commit')
  } catch (err) {
    db.exec('rollback')
    throw err
  }

  const page = db
    .prepare('select data, version from records where version > ? order by version limit ?')
    .all(input.since, BATCH_SIZE) as Pick<Row, 'data' | 'version'>[]
  for (const row of page) {
    const doc = parse(row.data)
    result.set(doc.id, doc)
  }
  const cursor = page.at(-1)?.version ?? version
  return { serverId, cursor, changes: [...result.values()], more: cursor < version, reset: false }
}
