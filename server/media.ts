import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export function isJpeg(bytes: Uint8Array) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

function imagePath(dataDir: string, id: string, thumb: boolean) {
  return join(dataDir, 'photos', id.slice(0, 2), `${id}${thumb ? '.thumb' : ''}.jpg`)
}

export async function getPhoto(dataDir: string, id: string, thumb: boolean) {
  try {
    return await readFile(imagePath(dataDir, id, thumb))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw err
  }
}

export async function savePhoto(dataDir: string, id: string, full: Uint8Array, thumb: Uint8Array) {
  await mkdir(join(dataDir, 'photos', id.slice(0, 2)), { recursive: true })
  for (const image of [full, thumb]) {
    const path = imagePath(dataDir, id, image === thumb)
    const tmp = `${path}.${randomUUID()}.tmp`
    try {
      await writeFile(tmp, image)
      await rename(tmp, path)
    } finally {
      await rm(tmp, { force: true })
    }
  }
}

export function recognize(executable: string, bytes: Uint8Array) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(executable, { timeout: 30_000, encoding: 'utf8' }, (error, text) => {
      if (error) reject(error)
      else resolve(text.trim())
    })
    child.stdin!.on('error', reject)
    child.stdin!.end(bytes)
  })
}
