// 用本机 Chrome 把主要流程真的点一遍。每个场景有自己的临时数据库、照片目录和浏览器上下文，
// 互不影响、同时跑；绝不连接常驻的厨房或账本。先 npm run build。
//   npm run test:browser            全部
//   npm run test:browser -- 买菜     只跑名字里带「买菜」的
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
import { readScan } from '../shared/scan.ts'

const review = join(root, 'dist/review')
const PHONE = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'zh-CN',
  timezoneId: 'America/New_York',
}
const LAPTOP = { viewport: { width: 1180, height: 860 }, locale: 'zh-CN', timezoneId: 'America/New_York' }

const button = (p, name, exact = true) => p.getByRole('button', { name, exact }).filter({ visible: true }).first()
const field = (p, name) => p.getByLabel(name, { exact: true }).filter({ visible: true }).first()
const text = (p, value, exact = false) => p.getByText(value, { exact }).filter({ visible: true }).first()
const seen = (locator) => locator.waitFor({ state: 'visible' })
const tab = (p, name) => p.getByRole('navigation').getByRole('button', { name, exact: true })

async function scrollSheet(page, last) {
  const dialog = page.getByRole('dialog')
  assert.ok((await dialog.boundingBox()).y > 0, '未滚动时保留顶部空隙')
  await last.scrollIntoViewIfNeeded()
  await page.waitForFunction(() => document.querySelector('[role="dialog"]').getBoundingClientRect().top === 0)
  assert.equal((await dialog.boundingBox()).height, page.viewportSize().height)
}

const AI_MODEL = 'cursor-grok-4.6-high-fast'
function scanReply(text, ingredients, steps, model = AI_MODEL) {
  const result = JSON.stringify({
    text,
    title: '',
    servings: 0,
    minutes: 0,
    tips: '',
    tags: [],
    ingredients: ingredients.map(([name, amount = '']) => ({ name, amount, group: '' })),
    steps,
  })
  const prefix = model === AI_MODEL ? '先读取当前目录的 `input.jpg`，只根据图中文字做转录和整理。' : ''
  return { ...readScan(prefix + result), model }
}

/** 一张带拍摄时间的“照片” */
async function picture(color, taken) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="700"><rect width="900" height="700" fill="#d9c7a8"/><circle cx="450" cy="350" r="290" fill="#fbf8f1"/><circle cx="450" cy="350" r="215" fill="${color}"/></svg>`
  let image = sharp(Buffer.from(svg)).jpeg()
  if (taken) image = image.withExif({ IFD2: { DateTimeOriginal: taken } })
  return { name: '饭.jpg', mimeType: 'image/jpeg', buffer: await image.toBuffer() }
}

/** AI 场景只用临时菜谱和模拟响应，不调用真实模型。 */
async function sampleDish(page, url) {
  await page.goto(`${url}/recipes/new`)
  await field(page, '菜名').fill('番茄炒蛋')
  await field(page, '写一样食材').fill('番茄 2 个、鸡蛋 3 个、白糖 2 小勺、盐 30 克')
  await page.keyboard.press('Enter')
  await seen(button(page, '白糖的用量'))
  await button(page, '加一步').click()
  await field(page, '第 1 步').fill('番茄切块，用蒜末和鸡蛋一起炒熟')
  await button(page, '10 分钟').click()
  await button(page, '存好').click()
  await seen(button(page, '菜谱体检'))
}

async function kitchen(browser, name, run) {
  const db = openDb(':memory:')
  const dir = await mkdtemp(join(tmpdir(), 'kitchen-browser-'))
  const cfg = {
    dataDir: dir,
    backupDir: join(dir, 'backup'),
    accessCode: randomUUID(),
    webDir: join(root, 'dist/client'),
    cursorOcr: null,
    tls: null,
    trustProxy: false,
  }
  const server = serve({ fetch: createApp(cfg, db).fetch, port: 0, hostname: '127.0.0.1' })
  await once(server, 'listening')
  const url = `http://127.0.0.1:${server.address().port}`
  const contexts = []
  const problems = []
  let shot = 0

  async function open(who, options = PHONE, extra = {}, address = url) {
    const context = await browser.newContext({ ...options, serviceWorkers: 'block', ...extra })
    contexts.push(context)
    const page = await context.newPage()
    page.setDefaultTimeout(7000)
    page.on('pageerror', (e) => problems.push(e.message))
    page.on(
      'console',
      (m) =>
        m.type() === 'error' &&
        !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text()) &&
        problems.push(m.text()),
    )
    await page.goto(address)
    await field(page, '家庭口令').fill(cfg.accessCode)
    await button(page, '进厨房').click()
    await button(page, `我是${who}`).click()
    await seen(tab(page, '餐桌'))
    return page
  }
  async function sync(page) {
    await tab(page, '我们').click()
    const done = page.waitForResponse((r) => r.url().endsWith('/api/sync') && r.ok())
    await button(page, '同步', false).click()
    await done
    await seen(text(page, '同步过'))
  }
  /** 横向不能滚；顺手留一张图给人看 */
  async function check(page, label) {
    await page.locator('.anim-hop').first().waitFor({ state: 'hidden' })
    assert.doesNotMatch(await page.locator('body').innerText(), /cursor|Gemini Neon|自动选择模型/i, label)
    const [content, width] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
    assert.ok(content <= width, `${label} 在 ${width} 宽时横向溢出到 ${content}`)
    await page.waitForTimeout(260)
    await page.screenshot({ path: join(review, `${name}-${String(++shot).padStart(2, '0')}-${label}.png`) })
  }

  try {
    await run({ url, open, sync, check, db })
    assert.deepEqual(problems, [], '页面报错')
  } catch (error) {
    for (const context of contexts)
      for (const page of context.pages()) {
        await page.screenshot({ path: join(review, `失败-${name}.png`) }).catch(() => {})
        console.error(
          `[${name}] ${page.url()}\n${(
            await page
              .locator('body')
              .innerText()
              .catch(() => '')
          ).slice(0, 1200)}`,
        )
      }
    throw error
  } finally {
    await Promise.all(contexts.map((c) => c.close()))
    server.close()
    db.close()
    await rm(dir, { recursive: true, force: true })
  }
}

const SCENES = {
  async 食材编辑({ open, sync, check }) {
    const phone = await open('喵喵')
    const press = (name) => button(phone, name).click()
    const done = () => button(phone, '选好了', false).click()
    const fixed = async (target) => {
      await target.scrollIntoViewIfNeeded()
      const position = () => target.evaluate((el) => [el.offsetLeft, el.offsetTop, el.parentElement.scrollLeft])
      const before = await position()
      await target.tap()
      assert.equal(await target.getAttribute('aria-pressed'), 'true')
      assert.deepEqual(await position(), before, `${await target.innerText()} 点选后不应移动`)
    }
    await tab(phone, '菜谱').click()
    await press('存第一道菜')
    await field(phone, '菜名').fill('家常拌面')
    await field(phone, '写一样食材').fill('姜 9 片、生抽 1 大勺')
    await phone.keyboard.press('Enter')
    await press('生抽的用量')
    await fixed(button(phone, '小勺'))
    assert.equal(await phone.getByRole('dialog').getByLabel('生抽的用量').inputValue(), '1 小勺')
    await fixed(button(phone, '大勺'))
    await fixed(button(phone, '料汁'))
    await press('好')
    await press('食材库')
    await press('一整套')
    const aromatics = phone.getByRole('dialog', { name: '加食材' }).getByRole('button', { name: /^葱姜蒜/ })
    await fixed(aromatics)
    await done()
    await seen(button(phone, '蒜的用量'))
    await press('食材库')
    await press('一整套')
    assert.equal(await aromatics.getAttribute('aria-pressed'), 'true')
    await aromatics.click()
    await done()
    assert.equal(await button(phone, '姜的用量').innerText(), '9 片')
    assert.equal(await button(phone, '蒜的用量').count(), 0)

    await press('食材库')
    await press('自定义')
    await press('新建食材')
    await field(phone, '食材名称').fill('自制柚香酱')
    await field(phone, '常用量').fill('1 大勺')
    await press('调料')
    await press('保存食材')
    await press('编辑自制柚香酱')
    await field(phone, '常用量').fill('2 小勺')
    await press('保存食材')
    await press('新建组合')
    await field(phone, '组合名称').fill('家常拌面汁')
    await press('挑食材')
    await press('番茄')
    await press('自定义')
    await button(phone, '自制柚香酱', false).click()
    await done()
    assert.equal(await field(phone, '自制柚香酱的常用量').inputValue(), '2 小勺')
    await field(phone, '自制柚香酱的常用量').fill('3 小勺')
    await press('保存组合')
    await press('一整套')
    await fixed(button(phone, '家常拌面汁', false))
    await check(phone, '勾选组合')
    await done()
    assert.equal(await button(phone, '自制柚香酱的用量').innerText(), '3 小勺')

    await fixed(button(phone, '下饭菜'))
    await fixed(button(phone, '早餐'))
    await press('加一步')
    const step = field(phone, '第 1 步')
    await step.fill('煮面拌匀')
    await step.evaluate((el) => el.setSelectionRange(2, 2))
    const touch = { isPrimary: true, pointerType: 'touch', button: 0 }
    await step.dispatchEvent('pointerdown', touch)
    await step.dispatchEvent('pointermove', { ...touch, clientY: 40 })
    await step.dispatchEvent('pointerup', touch)
    await phone.waitForTimeout(500)
    assert.equal(await button(phone, '换行').count(), 0)
    await step.dispatchEvent('pointerdown', touch)
    await seen(button(phone, '换行'))
    await step.dispatchEvent('pointerup', touch)
    await check(phone, '步骤内换行')
    await button(phone, '换行').tap()
    assert.equal(await step.inputValue(), '煮面\n拌匀')
    await phone.keyboard.insertText('加酱')
    assert.equal(await step.inputValue(), '煮面\n加酱拌匀')
    await step.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length))
    await phone.keyboard.press('Enter')
    await field(phone, '第 2 步').fill('装盘')
    await press('存好')
    await seen(text(phone, '加酱拌匀'))
    await press('编辑菜谱')
    assert.equal(await step.inputValue(), '煮面\n加酱拌匀')
    await press('存好')
    await press('返回')
    const filters = phone.getByRole('group', { name: '快速筛选' })
    await fixed(filters.getByRole('button', { name: '早餐' }))
    await sync(phone)

    const other = await open('汪汪')
    await tab(other, '菜单').click()
    await button(other, '买菜', false).click()
    await button(other, '挑').click()
    await button(other, '一整套').click()
    await button(other, '家常拌面汁', false).click()
    await seen(button(other, '选好了 · 共 2 样'))
    await button(other, '家常拌面汁', false).click()
    await seen(button(other, '选好了'))
    await button(other, '自定义').click()
    await check(other, '两人共享食材库')
    await button(other, '编辑家常拌面汁').click()
    await field(other, '组合名称').fill('柚香汁')
    await button(other, '保存组合').click()
    await button(other, '编辑柚香汁').click()
    await button(other, '删除组合').click()
    await button(other, '删除').click()
    await button(other, '编辑自制柚香酱').click()
    await button(other, '删除食材').click()
    await button(other, '删除').click()
    await seen(text(other, '存下常用食材和搭配'))
  },

  /** 贴文案 → 整理 → 改用量 → 加照片和场景 → 换人数 → 做菜模式 → 记一顿 → 另一部手机看到并打分 */
  async 菜谱({ open, sync, check }) {
    const [phone, other] = await Promise.all([open('喵喵'), open('汪汪', LAPTOP)])
    await tab(phone, '菜谱').click()
    await button(phone, '存第一道菜').click()
    await button(phone, '粘贴做法', false).click()
    await field(phone, '做法原文').fill(
      '【番茄炒蛋 - 阿姨的厨房 | 小红书】http://xhslink.com/a/kitchen\n2人份\n食材：番茄 2 个、鸡蛋 3 个\n调料：盐 1/2 小勺\n做法：\n1. 番茄切块，鸡蛋打散\n2. 番茄下锅炒 2 秒钟\n3. 鸡蛋回锅，炒 6 秒出锅\n#快手晚饭 #我的日常',
    )
    await seen(text(phone, '食材 3 样'))
    await check(phone, '粘贴预览')
    await button(phone, '放进菜谱').click()
    assert.equal(await field(phone, '菜名').inputValue(), '番茄炒蛋')
    assert.equal(await field(phone, '作者或版本名').inputValue(), '阿姨的厨房')
    await seen(button(phone, '快手晚饭').and(phone.locator('[aria-pressed="true"]')))
    assert.equal(await phone.getByText('我的日常').count(), 0)

    await button(phone, '食材库').click()
    await field(phone, '搜食材，也可以搜英文名').fill('scallion')
    await button(phone, '小葱').click()
    await field(phone, '搜食材，也可以搜英文名').fill('老干妈牛油')
    await button(phone, '加「老干妈牛油」').click()
    await check(phone, '食材库')
    await button(phone, '选好了', false).click()
    await button(phone, '小葱的用量').click()
    await button(phone, '4').click()
    assert.equal(await phone.getByRole('dialog').getByLabel('小葱的用量').inputValue(), '4 根')
    await check(phone, '改用量')
    await button(phone, '好').click()

    await phone.getByLabel('菜的照片').setInputFiles(await picture('#d9482b'))
    await seen(phone.getByText('封面', { exact: true }))
    await phone.getByLabel('给第 1 步加图').setInputFiles([await picture('#e25c36'), await picture('#f2b632')])
    await seen(button(phone, '步骤图第 2 张', false))
    // 裁一下封面
    await button(phone, '菜的照片第 1 张', false).click()
    await button(phone, '裁剪、旋转').click()
    await button(phone, '方形').click()
    await seen(phone.getByAltText('要裁的照片'))
    await check(phone, '裁剪')
    await button(phone, '就要这块').click()
    await phone.getByAltText('要裁的照片').waitFor({ state: 'hidden' })
    await check(phone, '编辑菜谱')
    await button(phone, '存好').click()

    await seen(phone.getByRole('heading', { name: '番茄炒蛋', exact: true }))
    assert.equal(await phone.getByRole('link', { name: '看原帖' }).getAttribute('href'), 'http://xhslink.com/a/kitchen')
    await button(phone, '几个人吃加一').click()
    await button(phone, '几个人吃加一').click()
    await seen(text(phone, '6 个', true))
    await seen(text(phone, '8 根', true))
    await check(phone, '菜谱详情')
    await button(phone, '加进买菜清单').click()
    await seen(text(phone, '5 样加进买菜清单'))

    await button(phone, '开始做').click()
    await seen(text(phone, '先备料'))
    await seen(text(phone, '4 人份'))
    await button(phone, '开火').click()
    await check(phone, '做菜模式')
    await button(phone, '下一步').click()
    await button(phone, '开始计时 6 秒', false)
      .waitFor({ state: 'hidden' })
      .catch(() => {})
    await button(phone, '下一步').click()
    await button(phone, '开始计时 6 秒').click()
    await seen(text(phone, '到点啦'))
    await button(phone, '点我停下', false).click({ force: true })
    await button(phone, '做好了').click()
    await button(phone, '记下这一顿').click()

    await phone.getByLabel('拍照或选照片').setInputFiles(await picture('#b5341d'))
    await button(phone, '一起做').click()
    await button(phone, '成品照、评分、下次记得').click()
    await button(phone, '5 分：绝了').click()
    await field(phone, '下次记得').fill('少放半勺糖')
    await check(phone, '记一顿')
    await button(phone, '记好了').click()
    await seen(text(phone, '下次：少放半勺糖'))
    // 从哪儿来回哪儿去：先回菜谱，再回列表
    await button(phone, '返回').click()
    await seen(text(phone, '做过 1 次'))
    await button(phone, '返回').click()
    await sync(phone)

    await sync(other)
    await tab(other, '餐桌').click()
    await button(other, '番茄炒蛋', false).click()
    await button(other, '3 分：好吃').click()
    await button(other, '我来说').click()
    await field(other, '我想说的').fill('汤汁拌饭绝了')
    await button(other, '说好了').click()
    await seen(text(other, '汤汁拌饭绝了'))
    await check(other, '电脑上的一顿饭')
    // 改了菜谱，那天照着做的内容不变
    await button(other, '菜谱').click()
    await seen(text(other, '少放半勺糖'))
    await check(other, '电脑上的菜谱')
    await button(other, '编辑菜谱').click()
    await field(other, '第 1 步').fill('改过的第一步')
    await button(other, '存好').click()
    await seen(text(other, '改过的第一步'))
    await button(other, '返回').click()
    await button(other, '当时照着做的').click()
    await seen(text(other, '番茄切块，鸡蛋打散'))
    await button(other, '返回').click()
    await sync(other)
    await sync(phone)
    await tab(phone, '餐桌').click()
    await button(phone, '番茄炒蛋', false).click()
    await seen(text(phone, '汤汁拌饭绝了'))
    await seen(text(phone, '好吃', true))
    await check(phone, '两人都打了分')
  },

  /** 模拟识字结果，浏览器测试不使用真实密钥或向外发送截图。 */
  async 识字({ open, check }) {
    const phone = await open('喵喵')
    const original = '食材\n番茄 2 个\n鸡蛋 3 个\n做法\n1. 先炒鸡蛋盛出\n2. 再炒番茄 3 分钟'
    await phone.route('**/api/ocr', (route) =>
      route.fulfill({
        json: scanReply(
          original,
          [
            ['番茄', '2 个'],
            ['鸡蛋', '3 个'],
          ],
          ['先炒鸡蛋盛出', '再炒番茄 3 分钟'],
          'Gemini Neon',
        ),
      }),
    )
    const shot = await sharp(
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="640"><rect width="1100" height="640" fill="white"/><g font-family="PingFang SC" font-size="52" fill="black">
      <text x="45" y="100">食材</text><text x="45" y="190">番茄 2 个</text><text x="45" y="280">鸡蛋 3 个</text><text x="45" y="390">做法</text><text x="45" y="480">1. 先炒鸡蛋盛出</text><text x="45" y="570">2. 再炒番茄 3 分钟</text></g></svg>`),
    )
      .png()
      .toBuffer()
    await phone.goto(`${new URL(phone.url()).origin}/recipes/new`)
    await phone.getByLabel('选截图来识字').setInputFiles({ name: '菜谱.png', mimeType: 'image/png', buffer: shot })
    await seen(button(phone, '放进菜谱').and(phone.locator(':enabled')))
    await seen(text(phone, '食材 2 样'))
    await seen(text(phone, 'AI 已识别', true))
    await check(phone, '认出来的字')
    await text(phone, '查看原文', true).click()
    assert.equal(await phone.getByLabel('截图识别状态').locator('details[open] p').innerText(), original)
    await check(phone, '识别原文')
    await text(phone, '收起原文', true).click()
    await button(phone, '放进菜谱').click()
    await field(phone, '菜名').fill('番茄炒蛋')
    await seen(text(phone, '存下的截图'))
    await button(phone, '存好').click()
    await seen(text(phone, '先炒鸡蛋盛出'))
    await seen(phone.getByRole('button', { name: /开始计时 3\s*分钟/ }))
  },

  async 花菜分镜({ open, check }) {
    const phone = await open('喵喵')
    const original =
      '锅里少油放花菜 盐 大火炒至两面微焦\n油热放豆瓣酱 干辣椒 蒜末炒香\n倒入花菜，放一勺生抽\n一勺蚝油，适量盐鸡精翻炒\n把青椒放进去，大火炒断生即可'
    const steps = [
      '锅里少油放花菜、盐，大火炒至两面微焦',
      '油热放豆瓣酱、干辣椒、蒜末炒香',
      '倒入花菜，放一勺生抽、一勺蚝油，适量盐鸡精翻炒',
      '把青椒放进去，大火炒断生即可',
    ]
    const reply = scanReply(
      original,
      [
        ['油', '少'],
        ['花菜'],
        ['盐', '适量'],
        ['豆瓣酱'],
        ['干辣椒'],
        ['蒜末'],
        ['生抽', '一勺'],
        ['蚝油', '一勺'],
        ['鸡精', '适量'],
        ['青椒'],
        ['小红书号', '123456789'],
      ],
      steps,
    )
    await phone.route('**/api/ocr', (route) => route.fulfill({ json: reply }))
    await tab(phone, '菜谱').click()
    await button(phone, '存第一道菜').click()
    await field(phone, '菜名').fill('炒花菜')
    await phone.getByLabel('选截图来识字').setInputFiles(await picture('#a9bb41'))
    await seen(text(phone, 'AI 已识别', true))
    await seen(text(phone, '食材 10 样', true))
    await seen(text(phone, '步骤 4 步', true))
    assert.equal(await text(phone, '小红书号').count(), 0)
    await check(phone, '食材与四步做法')
    await text(phone, '查看原文', true).click()
    assert.equal(await phone.getByLabel('截图识别状态').locator('details[open] p').innerText(), original)
    await text(phone, '收起原文', true).click()
    await text(phone, '编辑整理后的文字').click()
    assert.match(await field(phone, '做法原文').inputValue(), /生抽 一勺\n蚝油 一勺/)
    await scrollSheet(phone, field(phone, '做法原文'))
    await button(phone, '放进菜谱').click()
    assert.equal(await field(phone, '菜名').inputValue(), '炒花菜')
    assert.equal(await button(phone, '生抽的用量').innerText(), '一勺')
    assert.equal(await button(phone, '蚝油的用量').innerText(), '一勺')
    for (const [i, step] of steps.entries()) assert.equal(await field(phone, `第 ${i + 1} 步`).inputValue(), step)
  },

  async 多图识字({ open, check }) {
    const phone = await open('汪汪', { ...PHONE, viewport: { width: 340, height: 740 } })
    const first = Promise.withResolvers()
    const second = Promise.withResolvers()
    let calls = 0
    await phone.route('**/api/ocr', async (route) => {
      if (++calls === 1) {
        await first.promise
        return route.fulfill({ json: scanReply('食材\n青菜 1 把', [['青菜', '1 把']], [], 'Gemini Neon') })
      }
      if (calls === 2) {
        await second.promise
        return route.fulfill({ status: 503, json: { error: '截图识别功能不可用' } })
      }
      return route.fulfill({ json: scanReply('做法\n1. 炒青菜 2 分钟', [['青菜']], ['炒青菜 2 分钟'], 'auto') })
    })
    await phone.goto(`${new URL(phone.url()).origin}/recipes/new`)
    await phone
      .getByLabel('选截图来识字')
      .setInputFiles([await picture('#649753'), await picture('#efbb55'), await picture('#bb524a')])
    const rows = phone.getByLabel('截图识别状态').getByRole('listitem')
    await seen(
      rows
        .nth(0)
        .getByRole('timer')
        .filter({ hasText: /已用 [1-9]\d* 秒/ }),
    )
    await seen(rows.nth(1).getByText('等待中'))
    assert.equal(calls, 1)
    first.resolve()
    await seen(rows.nth(1).getByText('识别中'))
    await rows.nth(0).getByText('查看原文').click()
    await seen(rows.nth(0).getByText('青菜 1 把'))
    await check(phone, '逐张识别')
    second.resolve()
    await seen(rows.nth(1).getByText('截图识别功能不可用'))
    await seen(rows.nth(2).getByText('AI 已识别'))
    await seen(button(phone, '放进菜谱').and(phone.locator(':enabled')))
    assert.equal(calls, 3)
    assert.equal(await phone.getByRole('timer').count(), 0)
    await text(phone, '收起原文', true).click()
    await check(phone, '保留成功结果')
    await text(phone, '编辑整理后的文字').click()
    assert.equal(await field(phone, '做法原文').inputValue(), '食材\n青菜 1 把\n做法\n1. 炒青菜 2 分钟')
  },

  async 体检确认({ open, check, url }) {
    const phone = await open('喵喵', { ...PHONE, viewport: { width: 340, height: 740 } })
    const press = (name) => button(phone, name).click()
    await sampleDish(phone, url)
    const inputs = []
    await phone.route('**/api/ai', (route) => {
      inputs.push(route.request().postDataJSON())
      if (inputs.length === 1) return route.fulfill({ status: 503, json: { error: '厨房 AI 功能不可用' } })
      return route.fulfill({
        json: {
          model: AI_MODEL,
          summary: '有一处用量需要核对，还漏写了一样食材。',
          suggestions: [
            { kind: '待核对', reason: '两人份写了 30 克盐，请核对原图的小数点。', change: null },
            {
              kind: '问题',
              reason: '第 1 步用到蒜末，食材里没有蒜。',
              change: { field: 'ingredient', name: '蒜', amount: '2 瓣' },
            },
            {
              kind: '建议',
              reason: '鸡蛋先盛出，减少过度加热。',
              change: { field: 'step', index: 1, value: '先炒蛋盛出，炒好番茄再回锅' },
            },
          ],
        },
      })
    })
    await press('菜谱体检')
    assert.equal(inputs.length, 0)
    await seen(text(phone, '发给 AI，不含照片和下厨记录'))
    assert.ok((await phone.getByRole('dialog').boundingBox()).height < phone.viewportSize().height / 2)
    await press('开始体检')
    await seen(text(phone, '厨房 AI 功能不可用'))
    await press('开始体检')
    await seen(text(phone, 'AI 分析完成', true))
    assert.deepEqual(Object.keys(inputs[1]).sort(), ['method', 'name', 'task'])
    assert.equal(inputs[1].task, 'check')
    assert.equal(await phone.getByRole('checkbox').count(), 2)
    assert.equal(await phone.getByRole('checkbox', { checked: true }).count(), 0)
    assert.ok(await button(phone, '勾选想用的建议').isDisabled())
    await check(phone, '体检结果')
    await scrollSheet(phone, text(phone, '改为：先炒蛋盛出'))
    await field(phone, '采纳补充食材').check()
    await text(phone, '改为：蒜 2 瓣').scrollIntoViewIfNeeded()
    await check(phone, '逐条对比')
    await text(phone, 'AI 分析完成', true).scrollIntoViewIfNeeded()
    await check(phone, '回到顶部')
    assert.equal((await phone.getByRole('dialog').boundingBox()).y, 0, '回看开头时不自动收起')
    await phone.getByRole('dialog').getByRole('button', { name: '关闭' }).click()
    await press('编辑菜谱')
    await seen(field(phone, '菜名'))
    assert.equal(await button(phone, '蒜的用量').count(), 0)
    await press('返回')
    const choose = async () => {
      await press('菜谱体检')
      assert.ok((await phone.getByRole('dialog').boundingBox()).y > 0, '重新打开时不沿用上次的全屏')
      await press('开始体检')
      await field(phone, '采纳补充食材').check()
      await press('确认 1 条，去编辑')
    }
    await choose()
    await seen(text(phone, '已带入建议'))
    assert.equal(await button(phone, '蒜的用量').innerText(), '2 瓣')
    assert.equal(await field(phone, '第 1 步').inputValue(), '番茄切块，用蒜末和鸡蛋一起炒熟')
    await press('返回')
    await press('先放着，回头接着写')
    assert.equal(await text(phone, '2 瓣', true).count(), 0)
    await choose()
    await seen(text(phone, '这道菜还有草稿'))
    await phone.getByRole('dialog').getByRole('button', { name: '关闭' }).click()
    await press('编辑菜谱')
    await press('存好')
    await seen(text(phone, '2 瓣', true))
  },

  async 建议过期({ open, url, sync }) {
    const phone = await open('喵喵')
    await sampleDish(phone, url)
    const dish = phone.url()
    await phone.goto(url)
    await sync(phone)
    const other = await open('汪汪')
    await phone.route('**/api/ai', (route) =>
      route.fulfill({
        json: {
          model: AI_MODEL,
          summary: '考虑备菜时间',
          suggestions: [{ kind: '建议', reason: '加上备菜时间', change: { field: 'minutes', value: 15 } }],
        },
      }),
    )
    await phone.goto(dish)
    await button(phone, '菜谱体检').click()
    await button(phone, '开始体检').click()
    await field(phone, '采纳总时长').check()
    await button(phone, '确认 1 条，去编辑').click()
    await seen(text(phone, '已带入建议'))
    await other.goto(dish)
    await button(other, '编辑菜谱').click()
    await field(other, '菜名').fill('另一部手机改的菜谱')
    await button(other, '存好').click()
    await seen(text(other, '另一部手机改的菜谱'))
    await other.goto(url)
    await sync(other)
    await phone.reload()
    await seen(text(phone, '菜谱已更新，请重新分析后再确认'))
    assert.ok(await button(phone, '存好').isDisabled())
    await button(phone, '放弃草稿').click()
    await seen(text(phone, '另一部手机改的菜谱'))
  },

  async 口味分析({ open, url, check }) {
    const phone = await open('汪汪')
    const press = (name) => button(phone, name).click()
    await sampleDish(phone, url)
    const inputs = []
    await phone.route('**/api/ai', (route) => {
      inputs.push(route.request().postDataJSON())
      return route.fulfill({
        json: {
          model: AI_MODEL,
          summary: 'm-wang 上次觉得偏甜。还没有 m-miao 对这一版的反馈。',
          suggestions: [
            {
              kind: '建议',
              reason: '上次用了两小勺糖，试着先放一勺，出锅前尝味。',
              change: { field: 'amount', index: 3, value: '1 小勺' },
            },
          ],
        },
      })
    })
    await press('口味分析')
    await seen(text(phone, '这版做法还没有反馈'))
    await press('知道了')
    await press('记一次')
    await press('成品照、评分、下次记得')
    await press('4 分：很好吃')
    await field(phone, '下次记得').fill('有点甜，下次少放糖')
    await press('记好了')
    await seen(text(phone, '下次：有点甜'))
    await press('返回')
    await press('口味分析')
    await field(phone, '包含第 1 次反馈').uncheck()
    assert.ok(await button(phone, '分析选中的 0 次反馈').isDisabled())
    await field(phone, '包含第 1 次反馈').check()
    assert.equal(inputs.length, 0)
    await press('分析选中的 1 次反馈')
    await seen(text(phone, '汪汪 上次觉得偏甜'))
    assert.equal(inputs[0].task, 'taste')
    assert.equal(inputs[0].history[0].nextTime, '有点甜，下次少放糖')
    assert.deepEqual(inputs[0].history[0].tastes, [{ person: 'm-wang', score: 4, text: '' }])
    assert.doesNotMatch(JSON.stringify(inputs[0]), /喵喵|汪汪|[0-9a-f]{32}/)
    await field(phone, '采纳白糖').check()
    await check(phone, '保留原版')
    await press('确认 1 条，去编辑')
    assert.equal(await field(phone, '作者或版本名').inputValue(), '我们家的版本')
    assert.equal(await button(phone, '白糖的用量').innerText(), '1 小勺')
    await press('存好')
    await seen(text(phone, '2 小勺', true))
    await button(phone, '我们家的版本', false).click()
    await seen(text(phone, '1 小勺', true))
    await press('口味分析')
    await seen(text(phone, '这版做法还没有反馈'))
    assert.equal(inputs.length, 1)
  },

  async 出餐时间线({ open, url, check }) {
    const phone = await open('喵喵', { ...PHONE, viewport: { width: 340, height: 740 } })
    const press = (name) => button(phone, name).click()
    await sampleDish(phone, url)
    await press('排进菜单')
    await button(phone, '今天', false).click()
    await seen(text(phone, '今天的菜单加上了'))
    await press('返回')
    await tab(phone, '菜单').click()
    const inputs = []
    await phone.route('**/api/ai', (route) => {
      inputs.push(route.request().postDataJSON())
      return route.fulfill({
        json: {
          model: AI_MODEL,
          dishes: [
            { dish: 1, stages: [{ action: '炒番茄，放入鸡蛋翻匀', minutes: 10, tool: '炒锅', active: true }] },
            {
              dish: 2,
              stages: [
                { action: '切葱姜，处理鱼', minutes: 8, tool: '无', active: true },
                { action: '蒸鱼，注意火候', minutes: 10, tool: '蒸锅', active: true },
              ],
            },
          ],
        },
      })
    })
    await press('出餐时间线')
    await press('选菜')
    await field(phone, '搜菜谱，或者直接写菜名').fill('清蒸鱼')
    await press('加「清蒸鱼」')
    await button(phone, '排进时间线', false).click()
    await press('安排这 2 道菜')
    await seen(text(phone, '18:42', true))
    assert.equal(inputs[0].task, 'timeline')
    assert.deepEqual(
      inputs[0].dishes.map((d) => d.name),
      ['番茄炒蛋', '清蒸鱼'],
    )
    assert.equal(inputs[0].dishes[1].method, null)
    await check(phone, '两人两灶')
    await text(phone, '调整时间和分工', true).click()
    await press('灶眼减一')
    await seen(text(phone, '18:32', true))
    await press('我来做')
    await field(phone, '开饭时间').fill('00:10')
    await seen(text(phone, '前一天 23:42', true))
    assert.equal(inputs.length, 1)
    await phone.getByRole('dialog').getByRole('button', { name: '关闭' }).click()
    assert.equal(await text(phone, '清蒸鱼').count(), 0)
  },

  async 冰箱挑战({ open, url, check }) {
    const phone = await open('喵喵')
    const press = (name) => button(phone, name).click()
    await sampleDish(phone, url)
    await press('编辑菜谱')
    await press('另一种做法')
    await field(phone, '写一样食材').fill('番茄 1 个、鸡蛋 2 个')
    await phone.keyboard.press('Enter')
    await press('加一步')
    await field(phone, '第 1 步').fill('第二版：鸡蛋炒好后再放番茄')
    await press('存好')
    await seen(button(phone, '菜谱体检'))
    await press('返回')
    await tab(phone, '菜单').click()
    const inputs = []
    let photos = 0
    await phone.route('**/api/ai/fridge', (route) => {
      photos++
      assert.equal(route.request().headers()['content-type'], 'image/jpeg')
      return route.fulfill({ json: { model: AI_MODEL, foods: ['西红柿', '鸡蛋', '茄子'] } })
    })
    await phone.route('**/api/ai', (route) => {
      inputs.push(route.request().postDataJSON())
      return route.fulfill({
        json: {
          model: AI_MODEL,
          ideas: [
            {
              name: '葱花蒸蛋',
              minutes: 15,
              ingredients: [
                { name: '鸡蛋', amount: '2 个' },
                { name: '小葱', amount: '1 根' },
                { name: '盐', amount: '少许' },
              ],
              steps: ['加水和少许盐打散鸡蛋', '蒸熟，撒葱花'],
            },
          ],
        },
      })
    })
    await press('冰箱剩菜挑战')
    await phone.getByLabel('选择冰箱照片').setInputFiles(await picture('#c63928'))
    await seen(button(phone, '识别照片'))
    assert.equal(photos, 0)
    await press('识别照片')
    await seen(text(phone, 'AI 分析完成', true))
    assert.equal(photos, 1)
    assert.equal(await field(phone, '手头的食材').inputValue(), '番茄、鸡蛋、茄子')
    await check(phone, '确认识别的食材')
    await field(phone, '手头的食材').fill('西红柿、鸡蛋')
    await press('用这 2 样找菜谱')
    await seen(text(phone, '食材都对上了'))
    assert.equal(inputs.length, 0)
    await check(phone, '已有做法')
    await text(phone, '食材都对上了').click()
    await seen(text(phone, '第二版：鸡蛋炒好后再放番茄'))
    await press('返回')
    await press('冰箱剩菜挑战')
    await field(phone, '手头的食材').fill('鸡蛋')
    await press('用这 1 样找菜谱')
    await press('试试新菜')
    await press('推荐新做法')
    await text(phone, '葱花蒸蛋').click()
    await seen(text(phone, '还差 2 样：小葱、盐'))
    assert.deepEqual(inputs, [{ task: 'ideas', foods: ['鸡蛋'] }])
    await check(phone, '新做法')
    await press('选这份，去编辑新菜谱')
    assert.equal(await field(phone, '菜名').inputValue(), '葱花蒸蛋')
    await press('返回')
    await press('不要这次的改动')
    await tab(phone, '菜谱').click()
    assert.equal(await text(phone, '葱花蒸蛋').count(), 0)
  },

  /** 出去吃、从相册补记、日历、搜索、编辑和删除 */
  async 餐桌({ open, check }) {
    const phone = await open('汪汪')
    await check(phone, '空餐桌')
    await button(phone, '记第一顿').click()
    await button(phone, '出去吃').click()
    await field(phone, '店名').fill('鼎泰丰')
    await field(phone, '点了什么').fill('小笼包、酸辣汤')
    await phone.keyboard.press('Enter')
    await seen(button(phone, '去掉酸辣汤'))
    await button(phone, '4 分：很好吃').click()
    await field(phone, '想记住点什么').fill('排了很久')
    await check(phone, '出去吃')
    await button(phone, '记好了').click()
    await button(phone, '想在家做').first().click()
    await seen(text(phone, '放进想做里了'))
    await check(phone, '外面的一顿')
    await button(phone, '返回').click()

    await button(phone, '记一顿或存菜谱').click()
    await check(phone, '加号')
    await button(phone, '从相册补记以前的饭', false).click()
    await phone
      .getByLabel('从相册选照片')
      .setInputFiles([
        await picture('#6d9c3f', '2026:11:03 18:30:00'),
        await picture('#93401f', '2026:11:03 18:41:00'),
        await picture('#e9c479', '2026:11:05 12:10:00'),
      ])
    await seen(text(phone, '3 张照片分成了 2 顿'))
    await check(phone, '补记')
    await button(phone, '记下这 2 顿').click()
    await seen(text(phone, '补记了 2 顿'))
    await seen(text(phone, '11月5日'))
    await seen(text(phone, '晚餐 18:30'))
    await button(phone, '看日历').click()
    await button(phone, '上个月').click()
    await seen(button(phone, '11月3日，1 顿'))
    await button(phone, '11月3日，1 顿').click()
    await check(phone, '日历')
    await button(phone, '看时间线').click()
    await button(phone, '搜索吃过的饭').click()
    await field(phone, '搜菜名、店名、备注、日期').fill('鼎泰丰')
    await seen(text(phone, '找到 1 顿'))
    await button(phone, '小笼包', false).click()
    await button(phone, '编辑这顿饭').click()
    // 切回在家做，点过的菜名带过去；再切出来也不丢
    await button(phone, '在家做').click()
    await seen(phone.getByRole('heading', { name: '小笼包' }))
    await button(phone, '出去吃').click()
    await seen(button(phone, '去掉小笼包'))
    await button(phone, '返回').click()
    await button(phone, '不要这次的改动').click()
    await seen(text(phone, '鼎泰丰', true))
    await button(phone, '编辑这顿饭').click()
    await button(phone, '删掉这顿饭').click()
    await button(phone, '删掉').click()
    await seen(text(phone, '删掉了'))
    await seen(text(phone, '没找到「鼎泰丰」'))
  },

  /** 一个人点菜，另一个人看到；一起买菜，勾掉的两边都勾 */
  async 买菜({ open, sync, check, url }) {
    const [phone, other] = await Promise.all([open('喵喵'), open('汪汪')])
    await phone.goto(
      `${url}/recipes/new#share=${encodeURIComponent('【糖醋排骨 - 老王 | 小红书】 https://xhslink.com/a/recipe')}`,
    )
    assert.equal(await field(phone, '菜名').inputValue(), '糖醋排骨')
    await field(phone, '写一样食材').fill('排骨 500 克、番茄 2 个')
    await phone.keyboard.press('Enter')
    await button(phone, '加一步').click()
    await field(phone, '第 1 步').fill('排骨焯水')
    await phone.keyboard.press('Enter')
    await phone.keyboard.type('糖醋汁收浓')
    await button(phone, '存好').click()
    await seen(text(phone, '糖醋汁收浓'))
    await button(phone, '排进菜单').click()
    await button(phone, '今天', false).click()
    await seen(text(phone, '今天的菜单加上了糖醋排骨'))
    await button(phone, '返回').click()
    await tab(phone, '菜单').click()
    await button(phone, '点菜', true).click()
    await field(phone, '搜菜谱，或者直接写菜名').fill('妈妈的红烧肉')
    await button(phone, '加「妈妈的红烧肉」').click()
    await button(phone, '就点这些', false).click()
    await seen(text(phone, '妈妈的红烧肉'))
    await button(phone, '抽一道').count()
    await check(phone, '菜单')
    await button(phone, '把这几天要买的加进清单').click()
    await field(phone, '要买什么').fill('西红柿 3 个')
    await phone.keyboard.press('Enter')
    // 番茄和西红柿合成一行
    await seen(text(phone, '5 个', true))
    await seen(text(phone, '≈ 1.1 磅'))
    await check(phone, '买菜')
    await sync(phone)
    await sync(other)
    await tab(other, '菜单').click()
    await seen(text(other, '妈妈的红烧肉'))
    await button(other, '买菜', false).click()
    await button(other, '排骨', true).click()
    await seen(text(other, '买好了 1 样'))
    await sync(other)
    await sync(phone)
    await tab(phone, '菜单').click()
    await seen(text(phone, '买好了 1 样'))
  },

  /** http 地址存不下离线页面，联网时就要说清楚 */
  async 普通地址({ open, check, url }) {
    const phone = await open('喵喵', PHONE, {}, url.replace('127.0.0.1', 'kitchen.test'))
    await tab(phone, '我们').click()
    await seen(text(phone, '打不开', true))
    await text(phone, '这个图标是 http 地址').scrollIntoViewIfNeeded()
    await check(phone, '离线打不开')
  },

  /** 出门没网照样记；写到一半页面被清掉能接着写；装到桌面后离线也打得开 */
  async 离线({ open, sync, check, url }) {
    const [phone, other] = await Promise.all([open('喵喵', PHONE, { serviceWorkers: 'allow' }), open('汪汪')])
    await phone.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise((r) => setTimeout(r, 600))))
    await tab(phone, '我们').click()
    await seen(text(phone, '可以', true))
    await tab(phone, '餐桌').click()
    await phone.context().setOffline(true)
    await button(phone, '记一顿或存菜谱').click()
    await phone.getByLabel('拍照或选照片，记一顿饭').setInputFiles(await picture('#4c7a2c', '2026:12:01 19:20:00'))
    await seen(button(phone, '这顿的照片第 1 张', false))
    // 时间跟着照片走
    await phone.waitForFunction(() => document.querySelector('[aria-label="吃饭时间"]')?.value === '2026-12-01T19:20')
    await button(phone, '做了什么菜').click()
    await field(phone, '搜菜谱，或者直接写菜名').fill('清炒豆苗')
    await button(phone, '加「清炒豆苗」').click()
    await button(phone, '加到这顿', false).click()
    await field(phone, '想记住点什么').fill('停电那天点着蜡烛吃的')
    await phone.waitForTimeout(700)
    await phone.reload()
    await seen(text(phone, '接着上次没写完的'))
    assert.equal(await field(phone, '想记住点什么').inputValue(), '停电那天点着蜡烛吃的')
    await phone.goto(url)
    await seen(text(phone, '没写完'))
    await check(phone, '没写完的')
    await button(phone, '接着写').click()
    await seen(phone.getByRole('heading', { name: '清炒豆苗' }))
    await button(phone, '记好了').click()
    await seen(phone.getByRole('heading', { name: '12月1日晚餐' }).or(text(phone, '晚餐')))
    await button(phone, '返回').click()
    await tab(phone, '我们').click()
    await seen(text(phone, '项待传'))
    const uploaded = phone.waitForResponse(
      (r) => r.url().includes('/api/photos/') && r.request().method() === 'POST' && r.ok(),
    )
    await phone.context().setOffline(false)
    await uploaded
    await sync(phone)
    await sync(other)
    await tab(other, '餐桌').click()
    await button(other, '清炒豆苗', false).click()
    await button(other, '看大图：12月1日的晚餐 1').click()
    await seen(other.getByRole('dialog', { name: '看大图' }))
    await other.waitForFunction(() => document.querySelectorAll('[role=dialog] img').length >= 2)
    await check(other, '看大图')
    await button(other, '关闭').click()
  },
}

await mkdir(review, { recursive: true })
const wanted = process.argv.slice(2)
const names = Object.keys(SCENES).filter((n) => !wanted.length || wanted.some((w) => n.includes(w)))
// 127.0.0.1 在浏览器眼里算安全地址；要测普通的 http 地址得换个名字
const args = ['--host-resolver-rules=MAP kitchen.test 127.0.0.1']
const browser = await chromium.launch({ channel: 'chrome', headless: true, args })
const started = Date.now()
const results = await Promise.allSettled(names.map((name) => kitchen(browser, name, SCENES[name])))
await browser.close()
for (const [i, r] of results.entries())
  console.log(r.status === 'fulfilled' ? `✓ ${names[i]}` : `✗ ${names[i]}：${r.reason?.message ?? r.reason}`)
console.log(`用时 ${((Date.now() - started) / 1000).toFixed(1)} 秒，截图在 dist/review`)
process.exit(results.every((r) => r.status === 'fulfilled') ? 0 : 1)
