// SPDX-License-Identifier: GPL-3.0-or-later
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { precachePaths, serviceWorkerSource } from './src/app/pwa/serviceWorker.ts'

// Only the own origin (SPEC 11.1). The same policy is in the Caddyfile, which adds frame-ancestors.
const CSP = "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self'; " +
  "style-src-attr 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'"

/** The policy only in the build (the dev server needs inline code), and a service worker over all built files. */
function offline(): Plugin {
  let outDir = 'dist'
  let base = '/'
  return {
    name: 'stoerspiel-offline',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      base = config.base
    },
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
    closeBundle() {
      const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
        .filter((file) => file !== 'sw.js')
        .sort()
      const hash = createHash('sha256')
      for (const file of files) hash.update(file).update(readFileSync(join(outDir, file)))
      writeFileSync(join(outDir, 'sw.js'), serviceWorkerSource(precachePaths(files, base), hash.digest('hex').slice(0, 16), base))
    },
  }
}

export default defineConfig({
  // A site in a folder, such as GitHub Pages of a project, gives its path here.
  base: process.env.BASE_PATH || '/',
  plugins: [vue(), tailwindcss(), offline()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // No data: URLs, which the policy above would block.
  build: { assetsInlineLimit: 0 },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
})
