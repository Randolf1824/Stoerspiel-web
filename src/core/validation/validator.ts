// SPDX-License-Identifier: GPL-3.0-or-later
// Checks a parsed document against SPEC 4 and 5.3 and builds the model.
import type { JsonNode } from '../json/node'
import type { Document, DocumentKind, Issue } from '../model'
import { readHistory } from './historySchema'
import { Fields, Issues } from './reading'
import { readBundle, readExercise, readPlan, readSchedule } from './schemas'

const FORMAT = 1

/** `document` is undefined exactly if `issues` contains an error. */
export interface ValidationResult { document: Document | undefined; issues: Issue[] }

/**
 * `expected` is the kind that the source of the data requires (SPEC 4.9); `fileName` the name of an exercise or
 * plan file in the data folder, which has to match the id.
 */
export function validate(root: JsonNode, expected: DocumentKind, fileName?: string): ValidationResult {
  const issues = new Issues()
  const document = readDocument(root, expected, issues, fileName)
  return { document: issues.hasErrors ? undefined : document, issues: issues.all }
}

function readDocument(
  root: JsonNode, expected: DocumentKind, issues: Issues, fileName?: string,
): Document | undefined {
  if (root.type !== 'object') {
    issues.add('error', 'json.root_not_object', '', root)
    return undefined
  }
  const fields = new Fields(root, '', issues)
  if (!checkHeader(fields, expected)) return undefined
  switch (expected) {
    case 'exercise': return readExercise(fields, fileName)
    case 'plan': return readPlan(fields, fileName).plan
    case 'bundle': return readBundle(fields)
    case 'schedule': return readSchedule(fields)
    case 'history': return readHistory(fields)
  }
}

/** `format` and `kind` decide which schema applies, so the first problem here ends the validation. */
function checkHeader(fields: Fields, expected: DocumentKind): boolean {
  const format = fields.required('format')
  if (!format) return false
  if (format.node.type !== 'int') {
    format.error('schema.wrong_type', { expected: 'integer' })
    return false
  }
  if (format.node.value !== FORMAT) {
    format.error('schema.unsupported_format', { found: String(format.node.value) })
    return false
  }
  const kind = fields.required('kind')
  if (!kind) return false
  if (kind.node.type !== 'string') {
    kind.error('schema.wrong_type', { expected: 'string' })
    return false
  }
  if (kind.node.value !== expected) {
    kind.error('schema.wrong_kind', { expected, found: kind.node.value })
    return false
  }
  return true
}
