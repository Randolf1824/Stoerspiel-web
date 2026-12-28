// SPDX-License-Identifier: GPL-3.0-or-later
// The modules of one QR code (SPEC 6.6): alphanumeric mode, error correction M.
import qrcode from 'qrcode-generator'

/** The empty frame a reader needs around a code, in modules. */
export const QUIET = 4

/** Without the quiet zone; `dark` holds size x size modules, row by row. */
export interface QrMatrix {
  size: number
  dark: boolean[]
}

export function qrMatrix(frame: string): QrMatrix {
  // 0: the smallest version that holds the frame.
  const code = qrcode(0, 'M')
  code.addData(frame, 'Alphanumeric')
  code.make()
  const size = code.getModuleCount()
  const dark = Array.from({ length: size * size }, (_, i) => code.isDark(Math.floor(i / size), i % size))
  return { size, dark }
}
