// SPDX-License-Identifier: GPL-3.0-or-later
// The folders of testdata/ (SPEC 4.9, 4.12). Missing data must fail, never skip.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { DocumentKind, Issue } from '../src/core/model'
import { emit } from '../src/core/json/emitter'
import { parseJson } from '../src/core/json/parser'
import { importDocument } from '../src/core/security/safeImporter'
import { validate } from '../src/core/validation/validator'

const root = process.env.TESTDATA ?? fileURLToPath(new URL('../testdata', import.meta.url))
if (!existsSync(root)) throw new Error(`testdata directory not found: ${root}`)

const read = (path: string) => new Uint8Array(readFileSync(path))

function list(folder: string): string[] {
  const names = readdirSync(join(root, folder)).sort()
  if (names.length === 0) throw new Error(`no files in ${folder}`)
  return names
}

interface Expected { severity: string; code: string; path: string; line?: number; column?: number }
interface Expectation { source: DocumentKind; filename?: string; issues: Expected[] }

function cases(folder: string): [string, Expectation][] {
  return list(folder)
    .filter((name) => !name.endsWith('.expected.json'))
    .map((name) => {
      const expected = join(root, folder, name.replace(/\.json$/, '.expected.json'))
      return [name, JSON.parse(readFileSync(expected, 'utf8')) as Expectation]
    })
}

/** Unordered comparison; positions only where the expectation gives them. */
function expectIssues(expected: Expected[], actual: Issue[]) {
  const rest = [...actual]
  for (const want of expected) {
    const index = rest.findIndex((issue) =>
      issue.severity === want.severity && issue.code === want.code && issue.path === want.path &&
      (want.line === undefined || issue.line === want.line) &&
      (want.column === undefined || issue.column === want.column))
    expect(index, `missing ${JSON.stringify(want)} in ${JSON.stringify(actual)}`).toBeGreaterThanOrEqual(0)
    rest.splice(index, 1)
  }
  expect(rest).toEqual([])
}

const validFolders: [string, DocumentKind][] = [
  ['exercises', 'exercise'], ['plans', 'plan'], ['bundles', 'bundle'], ['schedule', 'schedule'],
  ['history', 'history'], ['starter/exercises', 'exercise'], ['starter/plans', 'plan'],
]

describe('valid', () => {
  it('has no folder that the test does not know', () => {
    const found = list('valid').flatMap((name) =>
      name === 'starter' ? list('valid/starter').map((sub) => `starter/${sub}`) : [name])
    expect(found.sort()).toEqual(validFolders.map(([folder]) => folder).sort())
  })

  const files = validFolders.flatMap(([folder, kind]) =>
    list(`valid/${folder}`).map((name) => [`${folder}/${name}`, name, kind] as const))

  it.each(files)('round trips %s byte for byte', (path, name, kind) => {
    const file = join(root, 'valid', path)
    expect(statSync(file).isFile()).toBe(true)
    const named = kind === 'exercise' || kind === 'plan' ? name : undefined
    const result = importDocument(read(file), kind, named)
    if (!result.ok) throw new Error(JSON.stringify(result.issues))
    expect(result.warnings).toEqual([])
    expect(Buffer.from(emit(result.document)).equals(readFileSync(file))).toBe(true)
  })
})

describe.each(['invalid', 'malicious'])('%s', (folder) => {
  it('pairs every case with an expectation', () => {
    const names = list(folder)
    const data = names.filter((name) => !name.endsWith('.expected.json'))
    expect(data.length).toBeGreaterThan(0)
    expect(names.filter((name) => name.endsWith('.expected.json')))
      .toEqual(data.map((name) => name.replace(/\.json$/, '.expected.json')).sort())
  })

  it.each(cases(folder))('%s', (name, expected) => {
    const bytes = read(join(root, folder, name))
    const errors = expected.issues.some((issue) => issue.severity === 'error')
    if (folder === 'malicious') {
      const result = importDocument(bytes, expected.source, expected.filename)
      expect(result.ok).toBe(!errors)
      expectIssues(expected.issues, result.ok ? result.warnings : result.issues)
      return
    }
    const parsed = parseJson(bytes)
    if (!parsed.ok) return expectIssues(expected.issues, [parsed.issue])
    const result = validate(parsed.root, expected.source, expected.filename)
    expect(result.document === undefined).toBe(errors)
    expectIssues(expected.issues, result.issues)
  }, 2000)
})

describe('json-suite', () => {
  const exceptions = new Map(
    (JSON.parse(readFileSync(join(root, 'json-suite/exceptions.json'), 'utf8')) as
      { cases: { file: string; code: string }[] }).cases.map((entry) => [entry.file, entry.code]))
  const files = list('json-suite').filter((name) => name.endsWith('.json') && name !== 'exceptions.json')

  it('has all three groups', () => {
    for (const prefix of ['y_', 'n_', 'i_']) expect(files.some((name) => name.startsWith(prefix))).toBe(true)
    expect(files.every((name) => /^[yni]_/.test(name))).toBe(true)
    for (const name of exceptions.keys()) expect(files).toContain(name)
  })

  it.each(files)('%s', (name) => {
    const result = parseJson(read(join(root, 'json-suite', name)))
    const code = result.ok ? undefined : result.issue.code
    if (name.startsWith('n_')) expect(code).toMatch(/^(json|security)\./)
    else if (name.startsWith('y_')) expect(code).toBe(exceptions.get(name))
  }, 2000)
})
