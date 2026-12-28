// SPDX-License-Identifier: GPL-3.0-or-later
// What an editor writes is read again exactly like a file from outside. This keeps the limits (size, numbers) and the
// rules of the diagram in one place.
import { emit } from '../json/emitter'
import type { Exercise, Issue, Plan } from '../model'
import { importDocument, maxBytes } from '../security/safeImporter'
import { isWritable } from './writable'

/** The first error of the file that `document` would become, or null. */
export function fileProblem(document: Exercise | Plan): Issue | null {
  if (!isWritable(document)) return { code: 'security.control_char', path: '', severity: 'error', args: {} }
  const bytes = new TextEncoder().encode(emit(document, 'file'))
  const limit = maxBytes(document.kind)
  if (bytes.length > limit) {
    return { code: 'security.too_large', path: '', severity: 'error', args: { limit: String(limit) } }
  }
  const result = importDocument(bytes, document.kind, `${document.id}.json`)
  return result.ok ? null : (result.issues.find((issue) => issue.severity === 'error') ?? null)
}
