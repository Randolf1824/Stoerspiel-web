// SPDX-License-Identifier: GPL-3.0-or-later
// Raw DEFLATE decompression (RFC 1951) with a hard output limit (SPEC 4.9, "zip bombs"). Own code because the
// limit must hold while decompressing, and truncated or trailing data must be refused.

export type Inflated = { type: 'data'; bytes: Uint8Array } | { type: 'tooLarge' } | { type: 'corrupt' }

class Corrupt extends Error {}
class TooLarge extends Error {}

/** A canonical Huffman code: how many codes of each length, and the symbols in code order. */
interface Huffman { counts: number[]; symbols: number[] }

const MAX_BITS = 15
const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
]
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
const DISTANCE_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577,
]
const DISTANCE_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
]
const CODE_LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]

/** An incomplete code is only allowed if it consists of at most one code of one bit, as zlib has it. */
function huffman(lengths: number[], allowIncomplete: boolean): Huffman {
  const counts = new Array<number>(MAX_BITS + 1).fill(0)
  for (const length of lengths) counts[length]!++
  const used = lengths.length - counts[0]!
  let left = 1
  for (let length = 1; length <= MAX_BITS; length++) {
    left = left * 2 - counts[length]!
    if (left < 0) throw new Corrupt()
  }
  if (left > 0 && !(allowIncomplete && used <= 1 && used === counts[1])) throw new Corrupt()
  const offsets = new Array<number>(MAX_BITS + 1).fill(0)
  for (let length = 1; length < MAX_BITS; length++) offsets[length + 1] = offsets[length]! + counts[length]!
  const symbols = new Array<number>(used)
  lengths.forEach((length, symbol) => {
    if (length !== 0) symbols[offsets[length]!++] = symbol
  })
  return { counts, symbols }
}

const range = (count: number, value: (i: number) => number) => Array.from({ length: count }, (_, i) => value(i))
const FIXED_LITERALS = huffman(range(288, (i) => (i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8)), false)
// 32 codes of 5 bits; the last two never occur in valid data.
const FIXED_DISTANCES = huffman(range(32, () => 5), false)

class Inflater {
  private position = 0
  private bits = 0
  private bitCount = 0
  private output = new Uint8Array(8192)
  private length = 0

  constructor(private readonly data: Uint8Array, private readonly maxBytes: number) {}

  run(): Uint8Array {
    let last = 0
    do {
      last = this.read(1)
      const type = this.read(2)
      if (type === 0) this.stored()
      else if (type === 1) this.codes(FIXED_LITERALS, FIXED_DISTANCES)
      else if (type === 2) this.dynamic()
      else throw new Corrupt()
    } while (last === 0)
    if (this.position !== this.data.length) throw new Corrupt()
    return this.output.slice(0, this.length)
  }

  private byte(): number {
    const value = this.data[this.position]
    if (value === undefined) throw new Corrupt()
    this.position++
    return value
  }

  private read(count: number): number {
    while (this.bitCount < count) {
      this.bits |= this.byte() << this.bitCount
      this.bitCount += 8
    }
    const value = this.bits & ((1 << count) - 1)
    this.bits >>>= count
    this.bitCount -= count
    return value
  }

  private push(value: number): void {
    if (this.length >= this.maxBytes) throw new TooLarge()
    if (this.length === this.output.length) {
      const grown = new Uint8Array(this.output.length * 2)
      grown.set(this.output)
      this.output = grown
    }
    this.output[this.length++] = value
  }

  private stored(): void {
    this.bits = 0
    this.bitCount = 0
    const size = this.byte() | (this.byte() << 8)
    const complement = this.byte() | (this.byte() << 8)
    if ((size ^ 0xffff) !== complement) throw new Corrupt()
    for (let i = 0; i < size; i++) this.push(this.byte())
  }

  private symbol(code: Huffman): number {
    let value = 0
    let first = 0
    let index = 0
    for (let length = 1; length <= MAX_BITS; length++) {
      value |= this.read(1)
      const count = code.counts[length]!
      if (value - first < count) return code.symbols[index + value - first]!
      index += count
      first = (first + count) << 1
      value <<= 1
    }
    throw new Corrupt()
  }

  private codes(literals: Huffman, distances: Huffman): void {
    for (let symbol = this.symbol(literals); symbol !== 256; symbol = this.symbol(literals)) {
      if (symbol < 256) {
        this.push(symbol)
        continue
      }
      const i = symbol - 257
      if (i >= LENGTH_BASE.length) throw new Corrupt()
      const size = LENGTH_BASE[i]! + this.read(LENGTH_EXTRA[i]!)
      const d = this.symbol(distances)
      if (d >= DISTANCE_BASE.length) throw new Corrupt()
      const distance = DISTANCE_BASE[d]! + this.read(DISTANCE_EXTRA[d]!)
      if (distance > this.length) throw new Corrupt()
      for (let n = 0; n < size; n++) this.push(this.output[this.length - distance]!)
    }
  }

  private dynamic(): void {
    const literalCount = this.read(5) + 257
    const distanceCount = this.read(5) + 1
    const codeCount = this.read(4) + 4
    if (literalCount > 286 || distanceCount > 30) throw new Corrupt()
    const codeLengths = new Array<number>(19).fill(0)
    for (let i = 0; i < codeCount; i++) codeLengths[CODE_LENGTH_ORDER[i]!] = this.read(3)
    const lengthCode = huffman(codeLengths, false)
    const lengths: number[] = []
    while (lengths.length < literalCount + distanceCount) {
      const symbol = this.symbol(lengthCode)
      if (symbol < 16) {
        lengths.push(symbol)
        continue
      }
      if (symbol === 16 && lengths.length === 0) throw new Corrupt()
      const value = symbol === 16 ? lengths[lengths.length - 1]! : 0
      let repeat = symbol === 16 ? 3 + this.read(2) : symbol === 17 ? 3 + this.read(3) : 11 + this.read(7)
      if (lengths.length + repeat > literalCount + distanceCount) throw new Corrupt()
      while (repeat-- > 0) lengths.push(value)
    }
    // Without an end of block the data could never end.
    if (lengths[256] === 0) throw new Corrupt()
    this.codes(huffman(lengths.slice(0, literalCount), true), huffman(lengths.slice(literalCount), true))
  }
}

export function inflateRaw(data: Uint8Array, maxBytes: number): Inflated {
  try {
    return { type: 'data', bytes: new Inflater(data, maxBytes).run() }
  } catch (error) {
    if (error instanceof TooLarge) return { type: 'tooLarge' }
    if (error instanceof Corrupt) return { type: 'corrupt' }
    throw error
  }
}
