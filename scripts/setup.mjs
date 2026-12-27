import { randomInt } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

if (existsSync('.env')) {
  console.log('已有厨房配置，保持不变。')
} else {
  const code = randomInt(10 ** 11, 10 ** 12)
  writeFileSync('.env', `ACCESS_CODE=${code}\nHOST=0.0.0.0\nPORT=5300\n`, { flag: 'wx', mode: 0o600 })
  console.log('已生成独立的 12 位家庭口令，仅保存在本机的 .env。')
}
