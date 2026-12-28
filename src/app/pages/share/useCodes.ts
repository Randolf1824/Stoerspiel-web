// SPDX-License-Identifier: GPL-3.0-or-later
// The codes of what is shared. They get a new set only when the content changes, so that a refresh of the library
// during a transfer does not mix old and new parts (SPEC 6.6).
import { computed, shallowRef, watch, type ShallowRef } from 'vue'
import { emit } from '../../../core/json/emitter'
import type { Bundle, Exercise } from '../../../core/model'
import { encodeFrames, randomSet } from '../../../core/share/qr'
import { qrMatrix, type QrMatrix } from './qrMatrix'

/** null if there is nothing to share or it is too large for QR codes. */
export function useCodes(
  source: () => Bundle | Exercise | null,
  random: () => number = Math.random,
): Readonly<ShallowRef<QrMatrix[] | null>> {
  const codes = shallowRef<QrMatrix[] | null>(null)
  const content = computed(() => {
    const document = source()
    return document ? emit(document, 'compact') : null
  })
  watch(content, () => {
    const document = source()
    codes.value = document ? (encodeFrames(document, randomSet(random))?.map(qrMatrix) ?? null) : null
  }, { immediate: true })
  return codes
}
