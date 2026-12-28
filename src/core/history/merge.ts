// SPDX-License-Identifier: GPL-3.0-or-later
// What an import of the log would do (SPEC 5.2). Trainings are told apart by their `uuid` only.
import type { History, HistoryEntry } from '../model'

/** `added` are the trainings to add, `known` how many are there already and stay as they are. */
export interface HistoryMerge { added: HistoryEntry[]; known: number }

export function mergeHistory(file: History, localUuids: ReadonlySet<string>): HistoryMerge {
  const added = file.entries.filter((entry) => !localUuids.has(entry.uuid))
  return { added, known: file.entries.length - added.length }
}
