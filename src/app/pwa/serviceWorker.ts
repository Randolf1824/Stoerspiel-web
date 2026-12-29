// SPDX-License-Identifier: GPL-3.0-or-later
// The source of the service worker, written by the build (vite.config.ts). Pure, so that it can run in Node.

/** The addresses to keep, from the file names of the build. A server may redirect /index.html, so it is kept as /. */
export const precachePaths = (files: readonly string[], base = '/'): string[] =>
  files.filter((f) => f !== 'sw.js').map((f) => (f === 'index.html' ? base : `${base}${f}`)).sort()

/**
 * Cache first for what was built; a new version waits until no page of the old one is open, so that nothing changes
 * under a running training.
 */
export function serviceWorkerSource(paths: readonly string[], version: string, base = '/'): string {
  return `// SPDX-License-Identifier: GPL-3.0-or-later
const CACHE = 'stoerspiel-${version}'
const FILES = ${JSON.stringify(paths)}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) =>
    cache.addAll(FILES.map((path) => new Request(path, { cache: 'reload' })))))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith('stoerspiel-') && key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  const wanted = request.mode === 'navigate' ? ${JSON.stringify(base)} : request
  event.respondWith(caches.match(wanted, { cacheName: CACHE, ignoreSearch: true, ignoreVary: true })
    .then((cached) => cached || fetch(request)))
})
`
}
