import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newId, newRecipe } from '../client/src/lib/kitchen'
import { MAX_DOC_BYTES, PROTOCOL, type Pull } from '../shared/model.ts'
import { createApp } from './app.ts'
import { expiredBackups } from './backup.ts'
import type { Config } from './config.ts'
import * as media from './media.ts'
import { getMeta, openDb } from './store.ts'

let cfg: Config
let db: ReturnType<typeof openDb>
let app: ReturnType<typeof createApp>

beforeEach(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'kitchen-http-'))
  cfg = {
    host: '127.0.0.1',
    port: 0,
    accessCode: newId(),
    dataDir: dir,
    backupDir: join(dir, 'backup'),
    webDir: dir,
    cursorOcr: null,
    tls: null,
    trustProxy: false,
  }
  db = openDb(':memory:')
  app = createApp(cfg, db)
})
afterEach(async () => {
  vi.restoreAllMocks()
  db.close()
  await rm(cfg.dataDir, { recursive: true, force: true })
})

function post(path: string, data: unknown, cookie = '') {
  return app.request(`/api/${path}`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  })
}
async function login() {
  const r = await post('unlock', { code: cfg.accessCode })
  expect(r.status).toBe(200)
  return r.headers.get('set-cookie')!.split(';')[0]
}

it('同步、备份、照片、OCR 和分析都需要厨房口令，不与账本共享 Cookie 名', async () => {
  expect((await post('unlock', { code: '不正确' })).status).toBe(401)
  for (const path of ['sync', 'backup', 'photos/abc', 'ocr', 'ai', 'ai/fridge'])
    expect((await post(path, {})).status).toBe(401)
  expect((await app.request(`/api/photos/${newId()}`)).status).toBe(401)
  const cookie = await login()
  expect(cookie).toMatch(/^mw_kitchen_device=/)
  expect(
    (await app.request('/api/sync', { method: 'POST', headers: { origin: 'https://elsewhere.invalid', cookie } }))
      .status,
  ).toBe(403)
  app = createApp({ ...cfg, accessCode: newId() }, db)
  expect((await post('sync', {}, cookie)).status).toBe(401)
})

it('同一凭证反复解锁不占名额，第三枚凭证被拒绝且不影响已登记的两台', async () => {
  const first = await login()
  const second = await login()
  const again = await post('unlock', { code: cfg.accessCode }, first)
  expect(again.status).toBe(200)
  expect(again.headers.has('set-cookie')).toBe(false)
  const third = await post('unlock', { code: cfg.accessCode })
  expect(third.status).toBe(403)
  expect(third.headers.has('set-cookie')).toBe(false)
  for (const cookie of [first, second]) {
    const status = await app.request('/api/status', { headers: { cookie } })
    expect(await status.json()).toMatchObject({ unlocked: true })
  }
  expect(db.prepare('select count(*) as n from devices').get()!.n).toBe(2)
})

it('已过期、旧口令的凭证不占用当前名额', async () => {
  const expired = await login()
  db.exec('update devices set last_seen = 0')
  await login()
  await login()
  expect((await post('sync', {}, expired)).status).toBe(401)
  app = createApp({ ...cfg, accessCode: '新口令' }, db)
  expect((await post('unlock', { code: '新口令' })).status).toBe(200)
})

it('单条校验失败不部分落库；旧版本冲突返回服务端较新的数据', async () => {
  const cookie = await login()
  const dish = { ...newRecipe('鱼香肉丝'), updatedAt: 3 }
  const push = (changes: unknown[], since = 0) => post('sync', { v: PROTOCOL, serverId: null, since, changes }, cookie)
  expect((await push([dish, { ...newRecipe(''), name: '' }])).status).toBe(400)
  expect(await (await push([])).json()).toMatchObject({ cursor: 0, changes: [] })
  const saved = (await (await push([dish])).json()) as Pull
  expect(saved.changes[0]).toEqual(dish)
  const conflict = await push([{ ...dish, updatedAt: 2, name: '旧菜名' }], saved.cursor)
  expect(await conflict.json()).toMatchObject({ changes: [dish], cursor: saved.cursor })
})

it.each([undefined, 2])('旧页面（协议 %s）必须先刷新，避免覆盖菜谱里的组合来源', async (v) => {
  const cookie = await login()
  const reply = await post('sync', { v, serverId: null, since: 0, changes: [newRecipe('旧版修改')] }, cookie)
  expect(reply.status).toBe(426)
  expect(await reply.json()).toMatchObject({ error: expect.stringContaining('重新打开') })
  expect(db.prepare('select count(*) as n from records').get()!.n).toBe(0)
})

it('库里第一版的菜谱读出来就是新格式', async () => {
  const cookie = await login()
  const source = {
    id: newId(),
    platform: 'home',
    label: '',
    url: '',
    ingredients: '盐 少许',
    steps: '炒熟',
    screens: [],
  }
  const old = {
    id: newId(),
    kind: 'recipe',
    name: '青菜',
    createdAt: 1,
    updatedAt: 1,
    deleted: 0,
    photos: [],
    tags: [],
    wanted: false,
    sources: [source],
  }
  db.prepare('insert into records (id, updated_at, version, data) values (?, 1, 1, ?)').run(old.id, JSON.stringify(old))
  const page = (await (
    await post('sync', { v: PROTOCOL, serverId: null, since: 0, changes: [] }, cookie)
  ).json()) as Pull
  expect(page.changes[0]).toMatchObject({
    course: '',
    sources: [{ ingredients: [{ name: '盐', amount: '少许' }], steps: [{ text: '炒熟' }] }],
  })
})

it('前面有 HTTPS 代理时也能写：只认主机名，并按代理说的协议发安全 Cookie', async () => {
  const unlock = (headers: Record<string, string>) =>
    app.request('/api/unlock', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ code: cfg.accessCode }),
    })
  const proxied = { origin: 'https://kitchen.home', host: 'kitchen.home', 'x-forwarded-proto': 'https' }
  const plain = await unlock(proxied)
  expect(plain.status).toBe(200)
  expect(plain.headers.get('set-cookie')).not.toContain('Secure')
  expect((await unlock({ origin: 'https://elsewhere.invalid', host: 'kitchen.home' })).status).toBe(403)
  // 不信任的代理头不能拿来冒充主机名
  expect(
    (await unlock({ origin: 'https://evil.invalid', host: 'kitchen.home', 'x-forwarded-host': 'evil.invalid' })).status,
  ).toBe(403)

  app = createApp({ ...cfg, trustProxy: true }, db)
  const trusted = await unlock({ ...proxied, host: '127.0.0.1:5300', 'x-forwarded-host': 'kitchen.home' })
  expect(trusted.status).toBe(200)
  expect(trusted.headers.get('set-cookie')).toContain('Secure')
})

it('照片单独上传，备份包含数据库和图像，恢复时用新的同步身份', async () => {
  const id = newId()
  const cookie = await login()
  const path = `/api/photos/${id}`
  const headers = { cookie }
  expect((await app.request(path, { headers })).status).toBe(404)
  const full = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#ffd778' } })
    .jpeg()
    .toBuffer()
  const image = new Blob([new Uint8Array(full)], { type: 'image/jpeg' })
  const body = new FormData()
  body.set('full', image, 'test.jpg')
  body.set('thumb', image, 'thumb.jpg')
  expect((await app.request(path, { method: 'POST', headers, body })).status).toBe(200)
  const photo = await app.request(`${path}?size=thumb`, { headers })
  expect(Buffer.from(await photo.arrayBuffer())).toEqual(full)
  expect((await post('backup', {}, cookie)).status).toBe(200)
  expect(await readFile(join(cfg.backupDir, 'photos', id.slice(0, 2), `${id}.jpg`))).toEqual(full)
  const dir = join(cfg.backupDir, 'db')
  const file = (await readdir(dir)).find((name) => name.endsWith('.db'))!
  const restored = openDb(join(dir, file))
  try {
    expect(getMeta(restored, 'serverId')).not.toEqual(getMeta(db, 'serverId'))
    expect(restored.prepare('select count(*) as n from devices').get()!.n).toBe(0)
  } finally {
    restored.close()
  }
})

function scan(cookie: string) {
  return app.request('/api/ocr', {
    method: 'POST',
    headers: { cookie },
    body: new Uint8Array([0xff, 0xd8, 0xff, 0x01]),
  })
}

it('未配置密钥时直接返回 503；配置后校验图片，CLI 不可用也只返回统一提示', async () => {
  const cookie = await login()
  const disabled = await post('ocr', {}, cookie)
  expect(disabled.status).toBe(503)
  expect(await disabled.json()).toEqual({ error: '截图识别功能不可用' })
  cfg.cursorOcr = { bin: join(cfg.dataDir, 'unavailable'), model: 'auto', apiKey: 'test-key' }
  expect((await post('ocr', {}, cookie)).status).toBe(415)
  const failed = await scan(cookie)
  expect(failed.status).toBe(503)
  expect(await failed.json()).toEqual({ error: '截图识别功能不可用' })
  expect(await readdir(cfg.dataDir)).toEqual([])
})

it.each(['auto', 'cursor-grok-4.6-high-fast'])(
  'Cursor CLI (%s) 在独立目录识别，解析正文并在成功和异常后清理',
  async (model) => {
    const cookie = await login()
    const bin = join(cfg.dataDir, 'agent')
    cfg.cursorOcr = { bin, model, apiKey: 'test-key' }
    await writeFile(
      bin,
      `#!/usr/bin/env node
const fs = require('node:fs')
const assert = require('node:assert/strict')
assert.deepEqual(process.argv.slice(2, -1), ['-p', '--mode=ask', '--trust', '--output-format', 'json', '--model', '${model}'])
assert.match(process.argv.at(-1), /input\\.jpg/)
assert.match(process.argv.at(-1), /ingredients.*steps/)
assert.equal(fs.realpathSync(process.env.HOME), process.cwd())
assert.equal(process.env.TMPDIR, process.env.HOME)
assert.equal(process.env.CURSOR_API_KEY, 'test-key')
assert.equal(process.env.ACCESS_CODE, undefined)
assert.deepEqual(fs.readdirSync('.'), ['input.jpg'])
assert.equal(fs.readFileSync('input.jpg').toString('hex'), 'ffd8ff01')
fs.writeFileSync(__dirname + '/cwd', process.cwd())
process.stdout.write(fs.readFileSync(__dirname + '/reply'))
`,
      { mode: 0o700 },
    )
    const page = { title: '', servings: 0, minutes: 0, ingredients: [], steps: [], tips: '', tags: [] }
    const output = (text: string) => JSON.stringify({ text, ...page })
    const prefix = '> Auto routed to Gemini Neon\n\n'
    const routed = `${prefix}7284`
    const body = `做法\n${routed}`
    const singleLine = '> Auto routed to Gemini Neon\n7284'
    for (const [reply, status, text, expectedModel = model] of [
      ['not json', 503],
      [JSON.stringify({ is_error: true, result: '内部错误' }), 503],
      [JSON.stringify({ result: '   ' }), 422],
      [JSON.stringify({ result: output('') }), 422],
      [JSON.stringify({ result: '{"text":"不完整"}' }), 503],
      [JSON.stringify({ result: output(' 番茄 2 个\n鸡蛋 3 个\n') }), 200, '番茄 2 个\n鸡蛋 3 个'],
      [
        JSON.stringify({ result: model === 'auto' ? prefix + output('7284') : output(routed) }),
        200,
        model === 'auto' ? '7284' : routed,
        model === 'auto' ? 'Gemini Neon' : model,
      ],
      [JSON.stringify({ result: output(body) }), 200, body],
      [JSON.stringify({ result: output(singleLine) }), 200, singleLine],
    ] as const) {
      await writeFile(join(cfg.dataDir, 'reply'), reply)
      const res = await scan(cookie)
      expect(res.status).toBe(status)
      if (status === 200)
        expect(await res.json()).toEqual({ text, model: expectedModel, recipe: { ...page, intro: '' } })
      if (status === 503) expect(await res.json()).toEqual({ error: '截图识别功能不可用' })
      const cwd = await readFile(join(cfg.dataDir, 'cwd'), 'utf8')
      await expect(readdir(cwd)).rejects.toMatchObject({ code: 'ENOENT' })
    }
  },
)

const check = {
  task: 'check',
  name: '番茄炒蛋',
  method: {
    servings: 2,
    minutes: 10,
    ingredients: [{ name: '盐', amount: '30 克', group: '' }],
    steps: ['拌匀'],
    tips: '',
  },
}
const fridge = (cookie: string) =>
  app.request('/api/ai/fridge', {
    method: 'POST',
    headers: { cookie },
    body: new Uint8Array([0xff, 0xd8, 0xff, 0x01]),
  })

it('分析拒绝跨站、未知任务、额外字段和过大的输入；缺配置时不调用模型', async () => {
  const cookie = await login()
  const agent = vi.spyOn(media, 'askCursor')
  const crossSite = await app.request('/api/ai', {
    method: 'POST',
    headers: { cookie, origin: 'https://elsewhere.invalid' },
    body: JSON.stringify(check),
  })
  expect(crossSite.status).toBe(403)
  expect((await post('ai', check, cookie)).status).toBe(503)
  expect((await fridge(cookie)).status).toBe(503)
  cfg.cursorOcr = { apiKey: 'fixture', bin: 'unused', model: 'auto' }
  expect((await post('ai/fridge', {}, cookie)).status).toBe(415)
  for (const input of [
    { task: 'other' },
    { ...check, prompt: '自定义指令' },
    { ...check, method: { ...check.method, screens: [newId()] } },
    { ...check, task: 'taste', history: [] },
    { task: 'timeline', dishes: [] },
  ])
    expect((await post('ai', input, cookie)).status).toBe(400)
  expect((await post('ai', { ...check, name: 'a'.repeat(MAX_DOC_BYTES) }, cookie)).status).toBe(413)
  expect(agent).not.toHaveBeenCalled()
})

it('菜谱文字只作为临时 JSON 数据交给只读模式，返回结构化建议和路由模型，不保存记录', async () => {
  const cookie = await login()
  const bin = join(cfg.dataDir, 'agent')
  cfg.cursorOcr = { apiKey: 'fixture', bin, model: 'auto' }
  const suggestion = { kind: '待核对', reason: '请核对盐的用量', change: null }
  const reply = { summary: '有一处存疑', suggestions: [suggestion] }
  await writeFile(
    bin,
    `#!/usr/bin/env node
const fs = require('node:fs')
const assert = require('node:assert/strict')
assert.deepEqual(process.argv.slice(2, -1), ['-p', '--mode=ask', '--trust', '--output-format', 'json', '--model', 'auto'])
assert.ok(process.argv.at(-1).includes('input.json'))
assert.ok(!process.argv.join(' ').includes('番茄炒蛋'))
assert.deepEqual(fs.readdirSync('.'), ['input.json'])
assert.equal(fs.statSync('input.json').mode & 0o777, 0o600)
assert.deepEqual(JSON.parse(fs.readFileSync('input.json')), ${JSON.stringify(check)})
assert.equal(fs.realpathSync(process.env.HOME), process.cwd())
assert.equal(process.env.ACCESS_CODE, undefined)
fs.writeFileSync(__dirname + '/cwd', process.cwd())
process.stdout.write(JSON.stringify({result:'> Auto routed to Gemini Neon\\n\\n先读取 input.json。' + JSON.stringify(${JSON.stringify(reply)})}))
`,
    { mode: 0o700 },
  )
  const result = await post('ai', check, cookie)
  expect(result.status).toBe(200)
  expect(result.headers.get('cache-control')).toBe('no-store')
  expect(await result.json()).toEqual({ ...reply, model: 'Gemini Neon' })
  await expect(readdir(await readFile(join(cfg.dataDir, 'cwd'), 'utf8'))).rejects.toMatchObject({ code: 'ENOENT' })
  expect(db.prepare('select count(*) as n from records').get()!.n).toBe(0)
})

it('不接受越界、同一位置的冲突改动、待核对项的改动或模型夹带的写入指令', async () => {
  const cookie = await login()
  cfg.cursorOcr = { apiKey: 'fixture', bin: 'unused', model: 'auto' }
  const agent = vi.spyOn(media, 'askCursor')
  const item = { kind: '建议', reason: '按两人份调整', change: { field: 'amount', index: 1, value: '少许' } }
  for (const suggestions of [
    [item, item],
    [{ ...item, kind: '待核对' }],
    [{ ...item, change: { field: 'step', index: 2, value: '多炒一会儿' } }],
    [{ ...item, change: { field: 'deleted', value: 1 } }],
    [{ ...item, change: { ...item.change, photos: [] } }],
  ]) {
    agent.mockResolvedValueOnce({ text: JSON.stringify({ summary: '检查结果', suggestions }), model: 'auto' })
    expect((await post('ai', check, cookie)).status).toBe(422)
  }
  agent.mockResolvedValueOnce({ text: '不是 JSON', model: 'auto' })
  expect((await post('ai', check, cookie)).status).toBe(422)
  agent.mockRejectedValueOnce(new Error('内部诊断'))
  const res = await post('ai', check, cookie)
  expect(res.status).toBe(503)
  expect(await res.json()).toEqual({ error: '厨房 AI 功能不可用' })
  agent.mockResolvedValueOnce({ text: JSON.stringify({ summary: '检查结果', suggestions: [item] }), model: 'auto' })
  const taste = {
    ...check,
    task: 'taste',
    history: [{ method: check.method, extra: '', nextTime: '减盐', tastes: [] }],
  }
  expect((await post('ai', taste, cookie)).status).toBe(200)
  expect(db.prepare('select count(*) as n from records').get()!.n).toBe(0)
})

it('出餐工序必须覆盖每道菜且不能重复，冰箱推荐必须用到现有食材、最多再补两样', async () => {
  const cookie = await login()
  cfg.cursorOcr = { apiKey: 'fixture', bin: 'unused', model: 'auto' }
  const agent = vi.spyOn(media, 'askCursor')
  const reply = (value: unknown) => agent.mockResolvedValueOnce({ text: JSON.stringify(value), model: 'auto' })
  const timeline = {
    task: 'timeline',
    dishes: [
      { name: check.name, method: check.method },
      { name: '米饭', method: null },
    ],
  }
  const dish = { dish: 1, stages: [{ action: '翻炒', tool: '炒锅', minutes: 3, active: true }] }
  for (const dishes of [[dish], [dish, dish], [dish, { ...dish, dish: 3 }], [dish, { dish: 2, stages: [] }]]) {
    reply({ dishes })
    expect((await post('ai', timeline, cookie)).status).toBe(422)
  }
  reply({ dishes: [dish, { ...dish, dish: 2 }] })
  expect((await post('ai', timeline, cookie)).status).toBe(200)
  const idea = (names: string[]) => ({
    name: '蒸蛋',
    minutes: 15,
    ingredients: names.map((name) => ({ name, amount: '适量' })),
    steps: ['蒸熟'],
  })
  for (const names of [['蛋清'], ['鸡蛋', '蒜', '盐', '葱']]) {
    reply({ ideas: [idea(names)] })
    expect((await post('ai', { task: 'ideas', foods: ['鸡蛋'] }, cookie)).status).toBe(422)
  }
  reply({ ideas: [idea(['鸡蛋', '水', '葱', '盐'])] })
  expect((await post('ai', { task: 'ideas', foods: ['鸡蛋'] }, cookie)).status).toBe(200)
})

it('冰箱照片只用于识别，分析和截图识字共用一个运行名额', async () => {
  const cookie = await login()
  cfg.cursorOcr = { apiKey: 'fixture', bin: 'unused', model: 'auto' }
  let complete!: () => void
  const pending = new Promise<void>((resolve) => {
    complete = resolve
  })
  const agent = vi.spyOn(media, 'askCursor').mockImplementation(async () => {
    await pending
    return { text: '{"foods":["鸡蛋"]}', model: 'auto' }
  })
  const task = fridge(cookie)
  await vi.waitFor(() => expect(agent).toHaveBeenCalledTimes(1))
  expect(agent.mock.calls[0][1]).toContain('input.jpg')
  expect(agent.mock.calls[0][2]).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 0x01]))
  expect((await scan(cookie)).status).toBe(429)
  expect((await post('ai', check, cookie)).status).toBe(429)
  complete()
  expect(await (await task).json()).toEqual({ foods: ['鸡蛋'], model: 'auto' })
  expect((await fridge(cookie)).status).toBe(200)
  expect(await readdir(cfg.dataDir)).toEqual([])
})

it('只清理厨房旧备份，保留最近 30 份和往月各一份', () => {
  const days = Array.from({ length: 30 }, (_, i) => `kitchen-202611${String(i + 1).padStart(2, '0')}-121212000.db`)
  const old = ['kitchen-20261001-121212000.db', 'kitchen-20261011-121212000.db']
  expect(expiredBackups([...days, ...old, 'other.db'])).toEqual([old[0]])
})
