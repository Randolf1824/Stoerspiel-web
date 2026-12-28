// SPDX-License-Identifier: GPL-3.0-or-later
// Base45 (RFC 9285), the alphabet of the alphanumeric mode of QR codes.
export const BASE45_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'

export function encodeBase45(bytes: Uint8Array): string {
  let text = ''
  for (let start = 0; start < bytes.length; start += 2) {
    const pair = start + 1 < bytes.length
    let value = pair ? bytes[start]! * 256 + bytes[start + 1]! : bytes[start]!
    for (let i = 0; i < (pair ? 3 : 2); i++) {
      text += BASE45_ALPHABET[value % 45]
      value = Math.floor(value / 45)
    }
  }
  return text
}

/** null if `text` is not Base45. */
export function decodeBase45(text: string): Uint8Array | null {
  if (text.length % 3 === 1) return null
  const bytes: number[] = []
  for (let start = 0; start < text.length; start += 3) {
    const group = text.slice(start, start + 3)
    let value = 0
    for (let i = group.length - 1; i >= 0; i--) {
      const digit = BASE45_ALPHABET.indexOf(group[i]!)
      if (digit < 0) return null
      value = value * 45 + digit
    }
    if (value > (group.length === 3 ? 0xffff : 0xff)) return null
    if (group.length === 3) bytes.push(value >> 8)
    bytes.push(value & 0xff)
  }
  return new Uint8Array(bytes)
}
