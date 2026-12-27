// 两个独立浏览器上下文、一次性口令和临时照片目录。绝不连接常驻厨房或账本。
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { chromium } from 'playwright-core'
import sharp from 'sharp'
import { createApp } from '../server/app.ts'
import { root } from '../server/config.ts'
import { openDb } from '../server/store.ts'

const db = openDb(':memory:')
const dir = await mkdtemp(join(tmpdir(), 'kitchen-browser-'))
const cfg = {
  dataDir: dir,
  backupDir: join(dir, 'backup'),
  accessCode: randomUUID(),
  webDir: join(root, 'dist/client'),
  ocrPath: join(root, 'dist/kitchen-ocr'),
}
const app = createApp(cfg, db)
const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' })
await once(server, 'listening')
const url = `http://127.0.0.1:${server.address().port}`
const errors = []
const button = (p, name) => p.getByRole('button', { name, exact: true })
const link = (p, name) => p.getByRole('link', { name, exact: true })
const field = (p, name) => p.getByLabel(name).filter({ visible: true })
const visible = (locator) => locator.waitFor({ state: 'visible' })
let browser

async function checkWidth(page) {
  const size = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  assert.ok(size[0] <= size[1], `${page.url()} 在 ${size[1]} 宽时发生横向溢出：${size[0]}`)
}

async function login(p, name) {
  p.setDefaultTimeout(8500)
  p.on('pageerror', (error) => errors.push(error.message))
  await p.goto(url)
  await field(p, '家庭口令').fill(cfg.accessCode)
  await button(p, '进入厨房').click()
  await button(p, `我是${name}`).click()
  await visible(link(p, '菜谱'))
}

async function sync(page) {
  await page.getByRole('link', { name: /我的厨房/ }).click()
  const response = page.waitForResponse((r) => r.url().endsWith('/api/sync') && r.ok())
  await button(page, '立即同步').click()
  await response
  await visible(page.getByText('已同步', { exact: true }))
  await link(page, '返回').click()
}

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  })
  const other = await browser.newPage({ viewport: { width: 1180, height: 860 }, locale: 'zh-CN' })
  await login(phone, '喵喵')
  await checkWidth(phone)
  await link(phone, '存第一道菜').click()
  await field(phone, '原始分享文案或链接').fill(
    '【番茄炒蛋 - 家常菜 | 小红书】 http://xhslink.com/a/kitchen 复制链接打开',
  )
  assert.equal(await field(phone, '菜名').inputValue(), '番茄炒蛋')
  await field(phone, '标签').fill('家常菜、快手菜')
  await button(phone, '想做').click()
  const screenshot = await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="370">
    <rect width="1100" height="370" fill="white"/><g font-family="PingFang SC" font-size="55" fill="black">
    <text x="45" y="110">食材：番茄 2 个、鸡蛋 3 个</text><text x="45" y="240">做法：先炒鸡蛋，再放番茄。</text></g></svg>`),
  )
    .png()
    .toBuffer()
  const plate = {
    name: '晚饭.jpg',
    mimeType: 'image/jpeg',
    buffer: await sharp('client/public/dish.svg').jpeg().toBuffer(),
  }
  await field(phone, '从截图识别食材和步骤').setInputFiles({
    name: '菜谱.png',
    mimeType: 'image/png',
    buffer: screenshot,
  })
  await button(phone, '确认追加').waitFor({ timeout: 35_000 })
  assert.match(await field(phone, '识别出的食材').inputValue(), /番茄/)
  assert.match(await field(phone, '识别出的步骤').inputValue(), /鸡蛋/)
  await button(phone, '确认追加').click()
  await button(phone, '添加来源').click()
  await field(phone, '原始分享文案或链接').fill('打开抖音，https://v.douyin.com/kitchen/ 看视频')
  await field(phone, '作者或版本名').fill('少油版')
  await checkWidth(phone)
  await button(phone, '保存菜谱').click()
  await visible(link(phone, '打开原帖'))
  assert.equal(await link(phone, '打开原帖').getAttribute('href'), 'http://xhslink.com/a/kitchen')
  await button(phone, '抖音 · 少油版').click()
  assert.equal(await link(phone, '打开原帖').getAttribute('href'), 'https://v.douyin.com/kitchen/')
  await button(phone, '小红书').click()
  await link(phone, '记一次做菜').click()
  await field(phone, '开饭时间').fill('2026-12-22T18:30')
  await button(phone, '晚餐').click()
  await button(phone, '一起做').click()
  await field(phone, '添加全桌照').setInputFiles(plate)
  await visible(button(phone, '查看照片 1'))
  await field(phone, '添加成品照').setInputFiles(plate)
  await visible(button(phone, '查看照片 1').nth(1))
  await phone.getByRole('button', { name: /额外步骤/ }).click()
  await field(phone, '额外步骤或调整').fill('先把番茄炒出汁')
  await field(phone, '下次提醒').fill('少放半勺糖')
  await button(phone, '添加菜品').click()
  await field(phone, '搜菜谱，或输入新菜名').fill('青菜汤')
  await button(phone, '新建「青菜汤」并选中').click()
  await button(phone, '加入这顿饭 · 1 道').click()
  await checkWidth(phone)
  await button(phone, '记好这顿饭').click()
  await visible(phone.getByText('12月22日的晚餐'))
  await checkWidth(phone)
  await link(phone, '返回').click()
  await sync(phone)
  await checkWidth(phone)
  await login(other, '汪汪')
  await field(other, '搜菜名、食材、标签或来源').fill('鸡蛋')
  await other.locator('.recipe-card:visible').getByText('番茄炒蛋').click()
  await visible(other.getByText('上次是喵喵和汪汪做的'))
  await visible(other.locator('.last-time').getByText(/少放半勺糖/))
  await button(other, '上次成品 1').click()
  await visible(other.getByRole('img', { name: '照片大图' }))
  await button(other, '关闭').click()
  await link(other, '编辑菜谱').click()
  await field(other, '做法步骤').fill('新做法：鸡蛋最后下锅')
  await button(other, '保存菜谱').click()
  await other.getByRole('link', { name: /看整桌/ }).click()
  await other.getByText('当时的做法 · 小红书').click()
  await visible(other.getByText(/先炒鸡蛋/))
  await checkWidth(other)
  await link(other, '返回').click()
  await sync(other)
  await sync(phone)
  await phone.locator('.recipe-card:visible').getByText('番茄炒蛋').click()
  await visible(phone.getByText('新做法：鸡蛋最后下锅'))
  await visible(phone.getByRole('img', { name: '上次成品 1' }))
  await checkWidth(phone)
  await phone.locator('.toast').waitFor({ state: 'hidden' })
  await mkdir(join(root, 'dist/review'), { recursive: true })
  await phone.screenshot({ path: join(root, 'dist/review/recipe.png') })

  await phone.context().setOffline(true)
  await link(phone, '再做一次').click()
  await field(phone, '添加成品照').setInputFiles(plate)
  await visible(button(phone, '查看照片 1'))
  await button(phone, '记好这顿饭').click()
  await visible(phone.getByRole('heading', { name: '番茄炒蛋', exact: true }))
  await link(phone, '返回').click()
  await visible(phone.getByText('未连上 Mac'))
  const uploaded = phone.waitForResponse(
    (r) => r.url().includes('/api/photos/') && r.request().method() === 'POST' && r.ok(),
  )
  await phone.context().setOffline(false)
  await uploaded
  await sync(other)
  await visible(other.getByText(/做过 2 次/))
  await other.goto(`${url}/recipes/new#share=${encodeURIComponent('【糖醋排骨】 https://xhslink.com/a/recipe')}`)
  assert.equal(await field(other, '菜名').inputValue(), '糖醋排骨')
  await checkWidth(other)
  assert.deepEqual(errors, [])
  console.log('已验证：双身份、截图 OCR、两种来源、快捷指令入口、照片、整餐、历史快照、离线重连与两端同步。')
} catch (error) {
  for (const context of browser?.contexts() ?? []) {
    for (const page of context.pages()) console.error(page.url(), await page.locator('body').innerText())
  }
  console.error(errors)
  throw error
} finally {
  await browser?.close()
  server.close()
  db.close()
  await rm(dir, { recursive: true, force: true })
}
