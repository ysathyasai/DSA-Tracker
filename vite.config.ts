import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['*.png', '*.webp'],
      manifest: {
        name: 'DSA Forge',
        short_name: 'DSA Forge',
        description: "Don't count problems. Build mastery.",
        theme_color: '#101211',
        background_color: '#101211',
        display: 'standalone',
        start_url: '/',
        icons: [192, 512].map((size) => ({
          src: '/forge-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
          purpose: 'any maskable',
        })),
      },
      workbox: {
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/__\//],
        globPatterns: ['**/*.{js,css,html,woff2,png,webp,webmanifest}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    outDir: mode === 'emulator' ? 'dist-emulator' : 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom/client'],
          auth: ['firebase/auth'],
          firestore: ['firebase/firestore'],
          charts: ['recharts'],
        },
      },
    },
  },
}))
