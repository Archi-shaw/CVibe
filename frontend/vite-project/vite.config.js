import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

const sharedDir = fileURLToPath(new URL('../../shared', import.meta.url))

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: { '@shared': sharedDir },
  },
  server: {
    fs: { allow: ['.', sharedDir] },
    // Same-origin API in development so the HttpOnly session cookie works without CORS.
    proxy: {
      '/api': { target: process.env.VITE_DEV_API_TARGET || 'http://localhost:8000', changeOrigin: false },
      '/uploads': { target: process.env.VITE_DEV_API_TARGET || 'http://localhost:8000', changeOrigin: false },
    },
  },
  build: {
    chunkSizeWarningLimit: 700,
  },
  // The server-side PDF bundle (src/print/serverEntry.jsx) is self-contained, so the API can load it
  // without the frontend's node_modules.
  ssr: { noExternal: true },
})
