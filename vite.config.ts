import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
function chunks(mode: string): Record<string, string[]> {
  const react = ['react', 'react-dom/client']
  if (mode === 'android') return { react }
  return { react, auth: ['firebase/auth'], firestore: ['firebase/firestore'], charts: ['recharts'] }
}

export default defineConfig(({ mode }) => ({
  resolve: {
    alias:
      mode === 'android'
        ? {
            './Charts': fileURLToPath(new URL('./src/Charts.android.tsx', import.meta.url)),
            '@fontsource-variable/inter/index.css': fileURLToPath(
              new URL('./src/android.css', import.meta.url),
            ),
          }
        : undefined,
  },
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      disable: mode === 'android',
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
    outDir: mode === 'android' ? 'dist-android' : mode === 'emulator' ? 'dist-emulator' : 'dist',
    rollupOptions: {
      output: {
        manualChunks: chunks(mode),
      },
    },
  },
}))
