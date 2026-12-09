import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.svg', 'icons/*.svg'],
      manifest: {
        name: 'Pulse — Veille & Pistes de Marché',
        short_name: 'Pulse',
        description: 'Application PWA d\'aide au trading, suivi d\'actualités et pistes d\'analyse de marché.',
        theme_color: '#0E0E10',
        background_color: '#0E0E10',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        lang: 'fr',
        icons: [
          {
            src: 'icons/icon-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'icons/icon-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.binance\.com\/api\/v3\//i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pulse-market-cache',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 120
              }
            }
          }
        ]
      }
    })
  ]
});
