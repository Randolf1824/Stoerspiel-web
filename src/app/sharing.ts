// SPDX-License-Identifier: GPL-3.0-or-later
// Handing files out (SPEC 11.4): the share menu of the browser, otherwise a download.
import { emit } from '../core/json/emitter'
import type { Bundle, Exercise } from '../core/model'
import { maxBytes } from '../core/security/safeImporter'

export type Download = (name: string, bytes: Uint8Array, type: string) => void

export const download: Download = (name, bytes, type) => {
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Some browsers start the download only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Call it from a click without waiting for anything before. */
export async function shareFile(name: string, bytes: Uint8Array, type = 'application/json'): Promise<void> {
  const file = new File([new Uint8Array(bytes)], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if ((error as DOMException).name === 'AbortError') return
    }
  }
  download(name, bytes, type)
}

/** A bundle or an exercise in the file style; false if it is too large to be received (SPEC 4.9). */
export async function shareDocument(shared: Bundle | Exercise): Promise<boolean> {
  const bytes = new TextEncoder().encode(emit(shared, 'file'))
  if (bytes.length > maxBytes(shared.kind)) return false
  // The id is validated, so it is a safe file name.
  await shareFile(`${shared.kind === 'bundle' ? shared.plan.id : shared.id}.json`, bytes)
  return true
}
