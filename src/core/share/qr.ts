// SPDX-License-Identifier: GPL-3.0-or-later
// The content of the QR codes of a plan or an exercise (SPEC 6.6): `TT1/<index>/<total>/<set>/<data>`.
import { deflateSync } from 'fflate'
import { emit } from '../json/emitter'
import type { Bundle, Exercise, ImportResult, Plan } from '../model'
import { importShared, maxBytes } from '../security/safeImporter'
import { BASE45_ALPHABET, decodeBase45, encodeBase45 } from './base45'
import { inflateRaw } from './inflate'

const PREFIX = 'TT1/'
export const MAX_PARTS = 16
/** Characters of data per code. TODO(spec): to be calibrated with real devices (SPEC 6.6). */
export const QR_CHUNK_CHARS = 1000
// No QR code holds more alphanumeric characters.
const MAX_FRAME = 4296

/** One part of a transfer; `index` counts from 1. */
export interface QrPart { index: number; total: number; set: string; data: string }

export type Frame =
  /** A link, a WLAN, anything else; it is never opened or acted upon (SPEC 4.9). */
  | { type: 'notATrainingCode' }
  /** Looks like one of ours but is broken. */
  | { type: 'invalid' }
  | { type: 'part'; part: QrPart }

export function readFrame(text: string): Frame {
  if (!text.startsWith(PREFIX)) return { type: 'notATrainingCode' }
  const invalid: Frame = { type: 'invalid' }
  if (text.length > MAX_FRAME) return invalid
  // The data may hold slashes itself.
  const fields = text.slice(PREFIX.length).split('/')
  if (fields.length < 4) return invalid
  const [index, total, set] = fields as [string, string, string]
  const data = fields.slice(3).join('/')
  const number = /^[1-9][0-9]?$/
  if (!number.test(index) || !number.test(total) || !/^[0-9A-F]{4}$/.test(set)) return invalid
  if (Number(total) > MAX_PARTS || Number(index) > Number(total)) return invalid
  // A part on its own need not be whole Base45: the split does not care about its groups.
  if (data === '' || [...data].some((char) => !BASE45_ALPHABET.includes(char))) return invalid
  return { type: 'part', part: { index: Number(index), total: Number(total), set, data } }
}

/** The parts of one export, in any order. Immutable; the first part decides which export it is. */
export interface QrCollector { set: string | null; total: number; parts: ReadonlyMap<number, string> }

export const emptyCollector = (): QrCollector => ({ set: null, total: 0, parts: new Map() })

export const isComplete = (collector: QrCollector): boolean =>
  collector.total > 0 && collector.parts.size === collector.total

export interface Addition { result: 'added' | 'duplicate' | 'otherSet'; collector: QrCollector }

export function addPart(collector: QrCollector, part: QrPart): Addition {
  if (collector.set !== null && (part.set !== collector.set || part.total !== collector.total)) {
    return { result: 'otherSet', collector }
  }
  if (collector.parts.has(part.index)) return { result: 'duplicate', collector }
  const parts = new Map(collector.parts).set(part.index, part.data)
  return { result: 'added', collector: { set: part.set, total: part.total, parts } }
}

/** The bundle or exercise of a complete transfer; it takes the same way in as all data from outside. */
export function readTransfer(collector: QrCollector): ImportResult {
  if (!isComplete(collector)) throw new Error('parts are missing')
  const text = Array.from({ length: collector.total }, (_, i) => collector.parts.get(i + 1)).join('')
  const compressed = decodeBase45(text)
  if (!compressed) return rejected('share.corrupt')
  const limit = maxBytes('bundle')
  const inflated = inflateRaw(compressed, limit)
  if (inflated.type === 'corrupt') return rejected('share.corrupt')
  if (inflated.type === 'tooLarge') return rejected('security.too_large', { limit: String(limit) })
  return importShared(inflated.bytes)
}

function rejected(code: string, args: Record<string, string> = {}): ImportResult {
  return { ok: false, issues: [{ code, path: '', severity: 'error', args }] }
}

/** Ties the parts of one export together; `random` returns numbers in [0, 1). */
export const randomSet = (random: () => number): string =>
  Math.floor(random() * 0x10000).toString(16).toUpperCase().padStart(4, '0')

/** null if it is too large to be received: over the limit of its kind or in too many codes. */
export function encodeFrames(document: Bundle | Exercise, set: string, chunkChars = QR_CHUNK_CHARS): string[] | null {
  const json = new TextEncoder().encode(emit(document, 'compact'))
  if (json.length > maxBytes(document.kind)) return null
  const text = encodeBase45(deflateSync(json, { level: 9 }))
  const total = Math.ceil(text.length / chunkChars)
  if (total > MAX_PARTS) return null
  return Array.from(
    { length: total },
    (_, i) => `${PREFIX}${i + 1}/${total}/${set}/${text.slice(i * chunkChars, (i + 1) * chunkChars)}`,
  )
}

/** The plan with all exercises it names (SPEC 4.7); null if one of them is missing. */
export function bundleOf(plan: Plan, exercises: ReadonlyMap<string, Exercise>): Bundle | null {
  const list: Exercise[] = []
  for (const id of new Set(plan.entries.map((entry) => entry.exercise))) {
    const exercise = exercises.get(id)
    if (!exercise) return null
    list.push(exercise)
  }
  return { kind: 'bundle', plan, exercises: list }
}
