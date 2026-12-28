// 生成 App 图标和浏览器小图标：npm run icons
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { appIcon } from '../client/src/art/scenes.ts'

const out = 'client/public'
await writeFile(`${out}/favicon.svg`, appIcon({ rounded: true, pad: 0 }))
const png = (name, size, pad) =>
  sharp(Buffer.from(appIcon({ rounded: false, pad })), { density: 400 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(`${out}/${name}.png`)
await png('apple-touch-icon', 180, 0.01)
await png('kitchen-192', 192, 0.01)
await png('kitchen-512', 512, 0.01)
// 安卓会把图标裁成圆的，四周多留一点
await png('kitchen-maskable-512', 512, 0.11)
