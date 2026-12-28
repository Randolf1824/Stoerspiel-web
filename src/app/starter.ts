// SPDX-License-Identifier: GPL-3.0-or-later
// The example exercises and plans (SPEC 6.9), byte-identical with testdata/valid/starter. Like all data they pass
// the SafeImporter (SPEC 4.9).
import type { Exercise, Plan } from '../core/model'
import { importDocument } from '../core/security/safeImporter'

const FILES = import.meta.glob<string>('./starter/*/*.json', { query: '?raw', import: 'default', eager: true })

/** Exercises first, so that no plan is there before its exercises. */
export function starterDocuments(): (Exercise | Plan)[] {
  return (['exercise', 'plan'] as const).flatMap((kind) =>
    Object.keys(FILES)
      .filter((path) => path.startsWith(`./starter/${kind}s/`))
      .sort()
      .flatMap((path) => {
        const name = path.slice(path.lastIndexOf('/') + 1)
        const result = importDocument(new TextEncoder().encode(FILES[path]), kind, name)
        return result.ok ? [result.document as Exercise | Plan] : []
      }))
}
