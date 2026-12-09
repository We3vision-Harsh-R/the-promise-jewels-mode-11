import { fileURLToPath, URL } from 'node:url'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync, constants as zlibConstants } from 'node:zlib'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Vite does not run as its own server any more. The Express app in
// server/src/server.ts loads this config and mounts Vite in middleware mode, so
// the website, the admin panel and the API are all served by one node process
// on one port. That also means no dev proxy is needed: /api/v1 is same-origin,
// and the HttpOnly auth cookies are sent without any CORS setup.
// Compresses every built JS/CSS/SVG/JSON file once, at build time, into
// "<file>.br" and "<file>.gz". The server hands those out as they are, so a
// request costs no CPU — on a shared host with a CPU cap that is the
// difference between compressing 300 KB on every visit and not at all.
function precompress() {
  return {
    name: 'precompress',
    apply: 'build',
    async closeBundle() {
      const root = fileURLToPath(new URL('./dist', import.meta.url))
      const walk = async (dir) => {
        for (const entry of await readdir(dir, { withFileTypes: true })) {
          const full = join(dir, entry.name)
          if (entry.isDirectory()) await walk(full)
          else if (/\.(js|css|svg|json|txt|xml)$/i.test(entry.name)) {
            const buf = await readFile(full)
            if (buf.length < 1024) continue
            await writeFile(full + '.br', brotliCompressSync(buf, {
              params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11, [zlibConstants.BROTLI_PARAM_SIZE_HINT]: buf.length },
            }))
            await writeFile(full + '.gz', gzipSync(buf, { level: 9 }))
          }
        }
      }
      await walk(root)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), precompress()],
  // Two pages: the public website (index.html) and the admin panel (admin.html).
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin.html', import.meta.url)),
      },
    },
  },
  resolve: {
    alias: {
      // Absolute imports from src. Folder moves no longer mean rewriting a
      // trail of ../../.. across dozens of files.
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
