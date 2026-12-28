// SPDX-License-Identifier: GPL-3.0-or-later
// Takes the texts over from the Android app: node scripts/strings.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const decode = (s) => {
  const quoted = s.startsWith('"') && s.endsWith('"')
  const text = quoted ? s.slice(1, -1) : s
  return text
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\(['"\\@?])/g, '$1')
    .replace(/%%/g, '%')
}

for (const [lang, dir] of [['en', 'values'], ['de', 'values-de']]) {
  const out = {}
  for (const file of [
    `../android_app/ui/src/commonMain/composeResources/${dir}/strings.xml`,
    `../android_app/app/src/main/res/${dir}/strings.xml`,
  ]) {
    const xml = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '')
    for (const [, name, value] of xml.matchAll(/<string name="([^"]+)"[^>]*>([\s\S]*?)<\/string>/g)) out[name] = decode(value)
    for (const [, name, body] of xml.matchAll(/<plurals name="([^"]+)"[^>]*>([\s\S]*?)<\/plurals>/g)) {
      out[name] = Object.fromEntries([...body.matchAll(/<item quantity="([^"]+)">([\s\S]*?)<\/item>/g)].map((m) => [m[1], decode(m[2])]))
    }
  }
  writeFileSync(new URL(`../src/i18n/${lang}.json`, import.meta.url), JSON.stringify(out, null, 2) + '\n')
}
