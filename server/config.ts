import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export const root = resolve(import.meta.dirname, '..')

export function config() {
  const env = resolve(root, '.env')
  if (existsSync(env)) process.loadEnvFile(env)
  const { PORT, HOST, ACCESS_CODE, DATA_DIR, BACKUP_DIR } = process.env
  const accessCode = ACCESS_CODE?.trim()
  if (!accessCode) throw new Error('请先运行 npm run setup，或在 .env 中设置厨房自己的 ACCESS_CODE')
  const dataDir = resolve(root, DATA_DIR || 'data')
  return {
    host: HOST || '127.0.0.1',
    port: Number(PORT || 5300),
    accessCode,
    dataDir,
    backupDir: resolve(root, BACKUP_DIR || `${dataDir}/backups`),
    webDir: resolve(root, 'dist/client'),
    ocrPath: resolve(root, 'dist/kitchen-ocr'),
  }
}

export type Config = ReturnType<typeof config>
