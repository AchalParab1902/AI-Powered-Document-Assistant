import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    // In development, forward /api calls to the Express server, so the
    // frontend can call "/api/..." with no CORS setup or hardcoded host.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
