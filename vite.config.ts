import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  build: { chunkSizeWarningLimit: 900 },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Been Slovensko',
        short_name: 'Been SK',
        description: 'Zaznač si hrady, jaskyne, kostolíky a ďalšie zaujímavosti Slovenska, ktoré si navštívil.',
        lang: 'sk',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#e6ecf8',
        theme_color: '#1b2c6b',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/\.[a-z0-9]+$/i],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        globIgnores: ['og.png'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname.endsWith('.supabase.co') && /\/rpc\/(app_data|regions_geojson|place_detail)/.test(url.pathname),
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'bs-data', expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
          {
            urlPattern: ({ url }) => /^(upload|thumb)\.wikimedia\.org$/.test(url.hostname),
            handler: 'CacheFirst',
            options: { cacheName: 'bs-photos', expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 }, cacheableResponse: { statuses: [0, 200] } },
          },
          {
            urlPattern: ({ url }) => /tiles\.freemap\.sk|tile\.openstreetmap\.org/.test(url.hostname),
            handler: 'CacheFirst',
            options: { cacheName: 'bs-tiles', expiration: { maxEntries: 1500, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
  ],
})
