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
const server = serve({ fetch: app.fetch, port: cfg.port, hostname: cfg.host }, ({ port }) => {
  console.log(`${new Date().toISOString()} 喵汪厨房已启动：http://${cfg.host}:${port}`)
})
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
