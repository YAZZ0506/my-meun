import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  root: 'client',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['kitchen.svg', 'apple-touch-icon.png', 'kitchen-scene.svg'],
      manifest: {
        name: '喵汪厨房',
        short_name: '喵汪厨房',
        lang: 'zh-CN',
        description: '两个人的菜谱和餐桌日记',
        display: 'standalone',
        theme_color: '#fff9ef',
        background_color: '#fff9ef',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/kitchen-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/kitchen-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  server: { host: '127.0.0.1', port: 5174, proxy: { '/api': 'http://127.0.0.1:5300' } },
  build: { outDir: '../dist/client', emptyOutDir: true },
})
