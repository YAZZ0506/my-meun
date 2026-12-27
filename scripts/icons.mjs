import sharp from 'sharp'

for (const size of [180, 192, 512]) {
  const name = size === 180 ? 'apple-touch-icon' : `kitchen-${size}`
  await sharp('client/public/kitchen.svg', { density: 480 })
    .resize(size, size)
    .flatten({ background: '#ffe398' })
    .png()
    .toFile(`client/public/${name}.png`)
}
