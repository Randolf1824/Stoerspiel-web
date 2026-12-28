// SPDX-License-Identifier: GPL-3.0-or-later
// The only way in for data from outside: files, shared content, QR codes, the starter set and stored data
// (SPEC 4.9). A document is accepted as a whole or not at all. Only the returned document may be kept, written by
// the emitter; the bytes that were read are never stored.
import { member, type JsonNode } from '../json/node'
import { parseJson } from '../json/parser'
import type { DocumentKind, ImportResult, Issue } from '../model'
import { validate } from '../validation/validator'

const KIB = 1024

const MAX_BYTES: Record<DocumentKind, number> = {
  exercise: 64 * KIB,
  plan: 64 * KIB,
  schedule: 4 * KIB,
  bundle: 512 * KIB,
  history: 5 * KIB * KIB,
}

/** Callers that read a stream or file should not load more than one byte beyond this. */
export function maxBytes(kind: DocumentKind): number {
  return MAX_BYTES[kind]
}

/**
 * `kind` is what the source of the data requires; `fileName` the name of an exercise or plan file in the data
 * folder, which has to match the id.
 */
export function importDocument(bytes: Uint8Array, kind: DocumentKind, fileName?: string): ImportResult {
  if (bytes.length > maxBytes(kind)) return tooLarge(kind)
  const parsed = parseJson(bytes)
  return parsed.ok ? check(parsed.root, kind, fileName) : rejected(parsed.issue)
}

/** For QR codes and shared files: a bundle or one exercise, told apart by `kind`. Anything else is a bundle. */
export function importShared(bytes: Uint8Array): ImportResult {
  if (bytes.length > maxBytes('bundle')) return tooLarge('bundle')
  const parsed = parseJson(bytes)
  if (!parsed.ok) return rejected(parsed.issue)
  const named = parsed.root.type === 'object' ? member(parsed.root, 'kind') : undefined
  const kind: DocumentKind = named?.type === 'string' && named.value === 'exercise' ? 'exercise' : 'bundle'
  return bytes.length > maxBytes(kind) ? tooLarge(kind) : check(parsed.root, kind)
}

function check(root: JsonNode, kind: DocumentKind, fileName?: string): ImportResult {
  const { document, issues } = validate(root, kind, fileName)
  if (!document) return { ok: false, issues }
  return { ok: true, document, warnings: issues.filter((issue) => issue.severity === 'warning') }
}

function tooLarge(kind: DocumentKind): ImportResult {
  const args = { limit: String(maxBytes(kind)) }
  return rejected({ code: 'security.too_large', path: '', severity: 'error', args })
}

function rejected(issue: Issue): ImportResult {
  return { ok: false, issues: [issue] }
}
