import { execFileSync, spawnSync } from 'node:child_process'
import { accessSync, constants, mkdirSync, rmSync, writeFileSync } from 'node:fs'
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

async function status(cfg) {
  if (!installed()) throw new Error('未安装喵汪厨房')
  const host = cfg.host === '0.0.0.0' ? '127.0.0.1' : cfg.host
  for (let attempt = 0; attempt < 12; attempt++) {
    const health = await fetch(`http://${host}:${cfg.port}/api/health`, { signal: AbortSignal.timeout(1500) })
      .then((r) => r.json())
      .catch(() => null)
    if (health?.ok && health.app === 'miaowang-kitchen') {
      const name =
        cfg.host === '0.0.0.0'
          ? `${execFileSync('scutil', ['--get', 'LocalHostName'], { encoding: 'utf8' }).trim()}.local`
          : host
      console.log(`喵汪厨房运行中：http://${name}:${cfg.port}/`)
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
