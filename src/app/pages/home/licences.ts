// SPDX-License-Identifier: GPL-3.0-or-later
// What the web app ships, with its source code, and the licences (SPEC 6.10). A new dependency gets its entry here.

export interface Licence {
  name: string
  licence: string
  /** the names in package.json this entry covers */
  packages: string[]
  /** loaded when it is opened */
  text: () => Promise<string>
}

const TEXTS = import.meta.glob<string>('./licences/*.txt', { query: '?raw', import: 'default' })

const entry = (name: string, licence: string, file: string, ...packages: string[]): Licence =>
  ({ name, licence, packages, text: TEXTS[`./licences/${file}.txt`]! })

export const LICENCES: readonly Licence[] = [
  entry('Störspiel', 'GPL-3.0-or-later', 'stoerspiel'),
  entry('Vue', 'MIT', 'vue', 'vue'),
  entry('Vue Router', 'MIT', 'vue-router', 'vue-router'),
  entry('jsQR', 'Apache-2.0', 'jsqr', 'jsqr'),
  entry('QR Code Generator (Kazuhiko Arase)', 'MIT', 'qrcode-generator', 'qrcode-generator'),
  entry('fflate', 'MIT', 'fflate', 'fflate'),
  entry('Tailwind CSS', 'MIT', 'tailwindcss', 'tailwindcss'),
  entry('Archivo', 'OFL-1.1', 'archivo', '@fontsource-variable/archivo'),
  entry('JSONTestSuite', 'MIT', 'jsontestsuite'),
]
