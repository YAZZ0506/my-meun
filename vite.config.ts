import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  root: 'client',
  resolve: { alias: { '@shared': path('./shared'), '@': path('./client/src') } },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: '喵汪厨房',
        short_name: '喵汪厨房',
        lang: 'zh-CN',
        description: '两个人的菜谱和餐桌日记',
        display: 'standalone',
        theme_color: '#fff9f0',
        background_color: '#fff9f0',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/kitchen-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/kitchen-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/kitchen-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: '记一顿', url: '/meals/new' },
          { name: '存菜谱', url: '/recipes/new' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  // 接口转给本机的后端。保留原来的 Host，后端才认得出是自己的页面发来的
  server: {
    host: '127.0.0.1',
    port: 5174,
    proxy: { '/api': { target: 'http://127.0.0.1:5300', changeOrigin: false } },
  },
  build: { outDir: '../dist/client', emptyOutDir: true },
})
