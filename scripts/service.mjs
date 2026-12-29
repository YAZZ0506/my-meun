import { execFileSync, spawnSync } from 'node:child_process'
import { accessSync, constants, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { request as http } from 'node:http'
import { request as https } from 'node:https'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { config, root } from '../server/config.ts'

const label = 'com.miaowang.kitchen'
const domain = `gui/${process.getuid()}`
const service = `${domain}/${label}`
const plist = join(homedir(), 'Library/LaunchAgents', `${label}.plist`)
const log = join(homedir(), 'Library/Logs/miaowang-kitchen.log')
const command = process.argv[2]
const installed = () => spawnSync('launchctl', ['print', service], { stdio: 'ignore' }).status === 0
const xml = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function install() {
  if (installed()) throw new Error('喵汪厨房已安装，更新请用 npm run release')
  mkdirSync(dirname(plist), { recursive: true })
  mkdirSync(dirname(log), { recursive: true })
  const content = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array><string>${xml(process.execPath)}</string><string>server/index.ts</string></array>
  <key>WorkingDirectory</key><string>${xml(root)}</string>
  <key>EnvironmentVariables</key><dict><key>NODE_ENV</key><string>production</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>${xml(log)}</string>
  <key>StandardErrorPath</key><string>${xml(log)}</string>
</dict></plist>
`
  writeFileSync(plist, content, { flag: 'wx' })
  execFileSync('plutil', ['-lint', plist], { stdio: 'inherit' })
  execFileSync('launchctl', ['bootstrap', domain, plist], { stdio: 'inherit' })
}

/** 查一下本机的服务。证书通常只签给局域网的名字，用 127.0.0.1 连时不校验 */
function health(cfg, host) {
  return new Promise((resolve) => {
    const options = { host, port: cfg.port, path: '/api/health', timeout: 1500, rejectUnauthorized: false }
    const req = (cfg.tls ? https : http)(options, (res) => {
      let body = ''
      res.on('data', (part) => (body += part))
      res.on('end', () => {
        try {
          resolve(JSON.parse(body))
        } catch {
          resolve(null)
        }
      })
    })
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve(null))
    req.end()
  })
}

async function status(cfg) {
  if (!installed()) throw new Error('未安装喵汪厨房')
  const host = cfg.host === '0.0.0.0' ? '127.0.0.1' : cfg.host
  for (let attempt = 0; attempt < 12; attempt++) {
    const reply = await health(cfg, host)
    if (reply?.ok && reply.app === 'miaowang-kitchen') {
      const name =
        cfg.host === '0.0.0.0'
          ? `${execFileSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8' }).trim()}.local`
          : host
      console.log(`喵汪厨房运行中：${cfg.tls ? 'https' : 'http'}://${name}:${cfg.port}/`)
      // 前面有反向代理时，HTTPS 由它负责
      if (!cfg.tls && !cfg.trustProxy) {
        console.log(
          '注意：现在是 http，手机离开家里的 Wi-Fi 就打不开厨房。换成 https 的步骤见 README「在外面也能打开」。',
        )
      }
      return
    }
    await delay(350)
  }
  throw new Error(`喵汪厨房未响应，请检查 ${log}`)
}

if (command === 'uninstall') {
  if (installed()) execFileSync('launchctl', ['bootout', service])
  rmSync(plist, { force: true })
  console.log('已卸载厨房服务，数据与备份保持不变。')
} else if (['install', 'restart', 'status'].includes(command)) {
  const cfg = config()
  if (command !== 'status') {
    accessSync(join(root, '.env'))
    accessSync(join(cfg.webDir, 'index.html'))
    accessSync(cfg.ocrPath, constants.X_OK)
    if (command === 'install') install()
    else execFileSync('launchctl', ['kickstart', '-k', service])
  }
  await status(cfg)
} else {
  console.log('用法：npm run service -- install | status | restart | uninstall')
}
