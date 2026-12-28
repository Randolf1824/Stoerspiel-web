// SPDX-License-Identifier: GPL-3.0-or-later
// SPEC 11.1: offline after the first load, nothing from other hosts.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { precachePaths, serviceWorkerSource } from '../src/app/pwa/serviceWorker'
import { THEME_KEY } from '../src/app/settings'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

describe('offline app', () => {
  it('precaches every built file, the entry page as /', () => {
    expect(precachePaths(['index.html', 'assets/a.js', 'sw.js', 'icon.svg'])).toEqual(['/', '/assets/a.js', '/icon.svg'])
  })

  it('does not take over a running page', () => {
    const source = serviceWorkerSource(['/'], 'v1')
    expect(source).toContain('stoerspiel-v1')
    expect(source).not.toContain('skipWaiting')
  })

  it('has no inline script in index.html and applies the theme from a file of its own', () => {
    const html = read('index.html')
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)/)
    expect(html).toContain('/theme-init.js')
    expect(read('public/theme-init.js')).toContain(THEME_KEY)
  })

  it('has a manifest that opens .json files and names icons that exist', () => {
    const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
      icons: { src: string }[]; file_handlers: { accept: Record<string, string[]> }[]
    }
    expect(manifest.file_handlers[0]!.accept['application/json']).toEqual(['.json'])
    for (const icon of manifest.icons) expect(() => read(`public${icon.src}`)).not.toThrow()
  })
})
