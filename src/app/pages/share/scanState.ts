// SPDX-License-Identifier: GPL-3.0-or-later
// Collects the parts the camera sees (SPEC 6.6). Codes are only ever read, never opened or acted upon (SPEC 4.9).
import type { ImportResult } from '../../../core/model'
import { addPart, emptyCollector, isComplete, readFrame, readTransfer, type QrCollector } from '../../../core/share/qr'

export type ScanNotice = 'notACode' | 'broken' | 'otherSet'
export type CameraAccess = 'checking' | 'ask' | 'granted' | 'denied' | 'none'

export interface ScanState {
  collector: QrCollector
  notice: ScanNotice | null
  done: boolean
}

export const initialScan = (): ScanState => ({ collector: emptyCollector(), notice: null, done: false })

/** `result` comes once, with the last part. The same state is returned if nothing changes. */
export function scan(state: ScanState, text: string): { state: ScanState; result?: ImportResult } {
  if (state.done) return { state }
  const notice = (next: ScanNotice) => ({ state: state.notice === next ? state : { ...state, notice: next } })
  const frame = readFrame(text)
  if (frame.type === 'notATrainingCode') return notice('notACode')
  if (frame.type === 'invalid') return notice('broken')
  const added = addPart(state.collector, frame.part)
  if (added.result === 'otherSet') return notice('otherSet')
  if (added.result === 'duplicate') return { state }
  const { collector } = added
  const done = isComplete(collector)
  return { state: { collector, notice: null, done }, result: done ? readTransfer(collector) : undefined }
}

/** What an error of `getUserMedia` means, by its name. */
export const cameraFailure = (name: string): 'denied' | 'none' =>
  name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'none'
