import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// The PDF viewer loads these on demand: fonts and character maps for PDFs that
// do not contain their own, and decoders for some image formats.
// Served as /pdfjs/... in development and copied into the build.
function pdfjsFiles() {
  const root = path.dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))
  const folders = ['cmaps', 'standard_fonts', 'wasm']
  const types = { '.js': 'text/javascript', '.wasm': 'application/wasm' }
  let outDir
  return {
    name: 'pdfjs-files',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    configureServer(server) {
      server.middlewares.use('/pdfjs', (req, res, next) => {
        const [folder, name] = req.url.split('?')[0].slice(1).split('/')
        const file = path.join(root, folder, path.basename(name ?? ''))
        if (!folders.includes(folder) || !name || !fs.existsSync(file)) return next()
        res.setHeader('Content-Type', types[path.extname(file)] ?? 'application/octet-stream')
        return fs.createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      if (!fs.existsSync(outDir)) return // the build failed or only the dev server ran
      for (const folder of folders) fs.cpSync(path.join(root, folder), path.join(outDir, 'pdfjs', folder), { recursive: true })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    pdfjsFiles(),
  ],
  server: {
    // In development, forward /api calls to the Express server, so the
    // frontend can call "/api/..." with no CORS setup or hardcoded host.
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
})
