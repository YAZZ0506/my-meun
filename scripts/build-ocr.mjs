import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

if (process.platform === 'darwin') {
  mkdirSync('dist', { recursive: true })
  execFileSync('xcrun', ['swiftc', '-O', 'scripts/recognize.swift', '-o', 'dist/kitchen-ocr'], { stdio: 'inherit' })
} else {
  console.warn('截图识别需要 macOS Vision，本次只构建网页。')
}
