import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../wwwroot',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        atlas: fileURLToPath(new URL('./atlas.html', import.meta.url)),
      },
    },
  },
  server: {
    proxy: {
      '/atlas-network': {
        target: process.env.ATLAS_NETWORK_URL || 'http://127.0.0.1:9418',
        changeOrigin: true,
      },
      '/atlas-activity': {
        target: process.env.ATLAS_ACTIVITY_URL || 'http://127.0.0.1:9417',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
})
