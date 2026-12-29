import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '..')

export function config() {
  const env = resolve(root, '.env')
  if (existsSync(env)) process.loadEnvFile(env)
  const { PORT, HOST, ACCESS_CODE, DATA_DIR, BACKUP_DIR, TLS_CERT, TLS_KEY, TRUST_PROXY } = process.env
  const accessCode = ACCESS_CODE?.trim()
  const apiKey = process.env.CURSOR_API_KEY?.trim()
  if (!accessCode) throw new Error('请先运行 npm run setup，或在 .env 中设置厨房自己的 ACCESS_CODE')
  if (!TLS_CERT !== !TLS_KEY) throw new Error('TLS_CERT 和 TLS_KEY 要一起填')
  const dataDir = resolve(root, DATA_DIR || 'data')
  const host = HOST || '127.0.0.1'
  return {
    host,
    port: Number(PORT || 5300),
    accessCode,
    dataDir,
    backupDir: resolve(root, BACKUP_DIR || `${dataDir}/backups`),
    webDir: resolve(root, 'dist/client'),
    cursorOcr: apiKey
      ? {
          apiKey,
          model: process.env.CURSOR_OCR_MODEL?.trim() || 'cursor-grok-4.6-medium-fast',
          bin: process.env.CURSOR_AGENT_BIN?.trim() || 'agent',
        }
      : null,
    tls: TLS_CERT && TLS_KEY ? { cert: resolve(root, TLS_CERT), key: resolve(root, TLS_KEY) } : null,
    /** 只监听本机时，能连进来的只有本机的反向代理，可以信它转发的头 */
    trustProxy: TRUST_PROXY ? /^(1|true|yes)$/i.test(TRUST_PROXY) : ['127.0.0.1', 'localhost', '::1'].includes(host),
  }
}

export type Config = ReturnType<typeof config>
