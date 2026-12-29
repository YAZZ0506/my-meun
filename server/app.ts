import type { DatabaseSync } from 'node:sqlite'
import { serveStatic } from '@hono/node-server/serve-static'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import { z } from 'zod'
import { adviceRequest, type AdviceRequest } from '../shared/advice.ts'
import {
  BATCH_SIZE,
  ID_PATTERN,
  MAX_DOC_BYTES,
  MAX_PHOTO_BYTES,
  MAX_THUMB_BYTES,
  PROTOCOL,
  syncRequest,
} from '../shared/model.ts'
import { advise } from './advice.ts'
import { kitchenAuth } from './auth.ts'
import { kitchenBackups } from './backup.ts'
import type { Config } from './config.ts'
import { getPhoto, isJpeg, recognize, savePhoto } from './media.ts'
import { sync } from './store.ts'

const limit = (maxSize: number) =>
  bodyLimit({
    maxSize,
    onError: (c) => c.json({ error: `请求太大，请控制在 ${Math.ceil(maxSize / 1024)} KB 内` }, 413),
  })
const unlockBody = z.object({ code: z.string().max(200) })

/** 只收本厨房页面发来的写操作。只比主机名：前面有 HTTPS 反向代理时，这里看到的协议是 http */
function sameHost(origin: string | undefined, host: string | undefined) {
  if (!origin) return true
  return URL.canParse(origin) && new URL(origin).host === host
}

export function createApp(cfg: Config, db: DatabaseSync, backups = kitchenBackups(db, cfg)) {
  const app = new Hono()
  const auth = kitchenAuth(db, cfg.accessCode, cfg.trustProxy)
  let active: 'ocr' | 'advice' | undefined
  const busy = (c: Context) =>
    c.json({ error: active === 'ocr' ? '正在识别另一张截图，请稍后再试' : '正在分析另一份请求，请稍后再试' }, 429)

  app.use('*', async (c, next) => {
    await next()
    c.header('X-Content-Type-Options', 'nosniff')
    c.header('Referrer-Policy', 'no-referrer')
    c.header(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    )
  })
  app.use('*', compress())
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store')
    const host = (cfg.trustProxy && c.req.header('x-forwarded-host')) || c.req.header('host') || new URL(c.req.url).host
    if (c.req.method === 'POST' && !sameHost(c.req.header('origin'), host))
      return c.json({ error: '只接受来自本厨房的操作' }, 403)
    await next()
  })

  app.get('/api/health', (c) => c.json({ ok: true, app: 'miaowang-kitchen' }))
  app.get('/api/status', (c) => {
    const unlocked = auth.unlocked(c)
    return c.json({ unlocked, lastBackupAt: unlocked ? backups.last() : 0 })
  })
  app.post('/api/unlock', limit(4096), async (c) => {
    const result = unlockBody.safeParse(await c.req.json().catch(() => null))
    if (!result.success) return c.json({ error: '请输入家庭口令' }, 400)
    return auth.unlock(c, result.data.code)
  })
  app.use('/api/*', async (c, next) => {
    if (!auth.unlocked(c)) return c.json({ error: '请先输入厨房口令' }, 401)
    await next()
  })
  app.post('/api/sync', limit(BATCH_SIZE * MAX_DOC_BYTES + 4096), async (c) => {
    const body = await c.req.json().catch(() => null)
    // 旧页面不认识新格式的菜谱，先别给它数据；它没传上来的改动还在手机里，刷新后会自动升级再传
    if (body && body.v !== PROTOCOL) return c.json({ error: '厨房更新了：关掉页面重新打开一次，记录都还在' }, 426)
    const input = syncRequest.safeParse(body)
    if (!input.success) return c.json({ error: '记录格式不对，改动仍保存在手机上' }, 400)
    return c.json(sync(db, input.data))
  })
  app.post('/api/photos/:id', limit(MAX_PHOTO_BYTES + MAX_THUMB_BYTES + 65536), async (c) => {
    const id = c.req.param('id')
    if (!ID_PATTERN.test(id)) return c.json({ error: '照片编号不对' }, 400)
    const { full, thumb } = await c.req.parseBody()
    if (!(full instanceof File && thumb instanceof File)) return c.json({ error: '缺少照片或缩略图' }, 400)
    if (full.size > MAX_PHOTO_BYTES || thumb.size > MAX_THUMB_BYTES) {
      return c.json({ error: '照片不能超过 12 MB，缩略图不能超过 1 MB' }, 413)
    }
    const bytes = new Uint8Array(await full.arrayBuffer())
    const small = new Uint8Array(await thumb.arrayBuffer())
    if (!isJpeg(bytes) || !isJpeg(small)) return c.json({ error: '照片需要 JPEG 格式' }, 415)
    await savePhoto(cfg.dataDir, id, bytes, small)
    return c.json({ ok: true })
  })
  app.get('/api/photos/:id', async (c) => {
    const id = c.req.param('id')
    if (!ID_PATTERN.test(id)) return c.json({ error: '照片编号不对' }, 400)
    const bytes = await getPhoto(cfg.dataDir, id, c.req.query('size') === 'thumb')
    if (!bytes) return c.json({ error: '原设备还没传完这张照片' }, 404)
    return c.body(bytes, 200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=31536000, immutable' })
  })
  app.post('/api/ocr', limit(MAX_PHOTO_BYTES), async (c) => {
    if (!cfg.cursorOcr) return c.json({ error: '截图识别功能不可用' }, 503)
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    if (!isJpeg(bytes)) return c.json({ error: '请上传截图或照片' }, 415)
    if (active) return busy(c)
    active = 'ocr'
    try {
      const result = await recognize(cfg.cursorOcr, bytes)
      if (!result?.text) return c.json({ error: '没认出文字，试试更清晰的截图' }, 422)
      return c.json(result)
    } catch {
      return c.json({ error: '截图识别功能不可用' }, 503)
    } finally {
      active = undefined
    }
  })
  const analyze = async (c: Context, input: AdviceRequest | Uint8Array) => {
    if (!cfg.cursorOcr) return c.json({ error: '厨房 AI 功能不可用' }, 503)
    if (active) return busy(c)
    active = 'advice'
    try {
      const result = await advise(cfg.cursorOcr, input)
      if (!result) return c.json({ error: '这次的分析结果不完整，请重试' }, 422)
      return c.json(result)
    } catch {
      return c.json({ error: '厨房 AI 功能不可用' }, 503)
    } finally {
      active = undefined
    }
  }
  app.post('/api/ai', limit(MAX_DOC_BYTES), async (c) => {
    const input = adviceRequest.safeParse(await c.req.json().catch(() => null))
    if (!input.success) return c.json({ error: '请检查要分析的内容' }, 400)
    return analyze(c, input.data)
  })
  app.post('/api/ai/fridge', limit(MAX_PHOTO_BYTES), async (c) => {
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    if (!isJpeg(bytes)) return c.json({ error: '请上传冰箱照片' }, 415)
    return analyze(c, bytes)
  })
  app.post('/api/backup', async (c) => c.json({ at: await backups.run() }))
  app.all('/api/*', (c) => c.json({ error: '接口不存在' }, 404))
  app.use('*', async (c, next) => {
    c.header('Cache-Control', c.req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache')
    await next()
  })
  app.get('*', serveStatic({ root: cfg.webDir }))
  app.get('*', serveStatic({ root: cfg.webDir, path: 'index.html' }))
  app.onError((err, c) => {
    console.error('厨房服务错误', c.req.path, err.message)
    return c.json({ error: '厨房服务出错，请稍后重试' }, 500)
  })
  return app
}
