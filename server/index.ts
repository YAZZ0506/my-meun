import { readFileSync } from 'node:fs'
import { createServer as createHttpsServer } from 'node:https'
import { join } from 'node:path'
import { serve } from '@hono/node-server'
import { createApp } from './app.ts'
import { kitchenBackups } from './backup.ts'
import { config } from './config.ts'
import { openDb } from './store.ts'

const cfg = config()
const db = openDb(join(cfg.dataDir, 'kitchen.db'))
const backups = kitchenBackups(db, cfg)
const app = createApp(cfg, db, backups)
const tls = cfg.tls && { cert: readFileSync(cfg.tls.cert), key: readFileSync(cfg.tls.key) }
const server = serve(
  {
    fetch: app.fetch,
    port: cfg.port,
    hostname: cfg.host,
    ...(tls ? { createServer: createHttpsServer, serverOptions: tls } : {}),
  },
  ({ port }) => {
    console.log(`${new Date().toISOString()} 喵汪厨房已启动：${tls ? 'https' : 'http'}://${cfg.host}:${port}`)
  },
)
const stopBackups = backups.schedule()

function shutdown() {
  stopBackups()
  server.close(() => {
    db.close()
    process.exit(0)
  })
  setTimeout(() => process.exit(0), 5000).unref()
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
