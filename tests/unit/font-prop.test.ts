import { brotliCompressSync, brotliDecompressSync } from "node:zlib"
import { describe, expect, it } from "vitest"

import { clearPropMirroring, patchQcfFont } from "../../scripts/lib/font-prop.ts"

/** An AAT prop table (v2, format 1, lookup format 2) from glyph segments. */
function propTable(segments: [last: number, first: number, value: number][]): Buffer {
  const units = [...segments, [0xffff, 0xffff, 0] as [number, number, number]]
  const out = Buffer.alloc(20 + units.length * 6)
  out.writeUInt32BE(0x00020000, 0)
  out.writeUInt16BE(1, 4) // format: has a lookup
  out.writeUInt16BE(0, 6) // default properties
  out.writeUInt16BE(2, 8) // segment-single lookup
  out.writeUInt16BE(6, 10) // unitSize
  out.writeUInt16BE(units.length, 12)
  units.forEach(([last, first, value], i) => {
    out.writeUInt16BE(last, 20 + i * 6)
    out.writeUInt16BE(first, 22 + i * 6)
    out.writeUInt16BE(value, 24 + i * 6)
  })
  return out
}

const valuesOf = (prop: Buffer): number[] => {
  const count = prop.readUInt16BE(12) - 1
  return Array.from({ length: count }, (_, i) => prop.readUInt16BE(24 + i * 6))
}

/** A one-table WOFF2 holding just `bytes` under `knownTag`, untransformed. */
function woff2WithTable(knownTag: number, bytes: Buffer): Buffer {
  const compressed = brotliCompressSync(bytes)
  const dirLength = 1 + 1 // flags + UIntBase128 (the table fits in one byte)
  const end = 48 + dirLength
  const total = end + compressed.length + ((4 - ((end + compressed.length) % 4)) % 4)
  const out = Buffer.alloc(total)
  out.writeUInt32BE(0x774f4632, 0)
  out.writeUInt32BE(0x00010000, 4)
  out.writeUInt32BE(total, 8)
  out.writeUInt16BE(1, 12)
  out.writeUInt32BE(12 + 16 + bytes.length, 16)
  out.writeUInt32BE(compressed.length, 20)
  out.writeUInt8(knownTag, 48)
  out.writeUInt8(bytes.length, 49)
  compressed.copy(out, end)
  return out
}

/** A `morx` table with `nChains` chains, each given as raw bytes. */
function morxTable(nChains: number, chains = 8): Buffer {
  const out = Buffer.alloc(8 + chains)
  out.writeUInt16BE(2, 0)
  out.writeUInt32BE(nChains, 4)
  return out
}

describe("clearPropMirroring", () => {
  it("drops the mirror flag and complement offset, keeping the direction class", () => {
    // Values seen in QCF_P554: braceleft 0x120B (+2), braceright 0x1E0B (-2).
    const prop = propTable([
      [10, 10, 0x120b],
      [12, 12, 0x1e0b],
      [13, 13, 0x000b],
    ])
    expect(clearPropMirroring(prop)).toBe(2)
    expect(valuesOf(prop)).toEqual([0x000b, 0x000b, 0x000b])
  })

  it("leaves a table with no mirrored glyph untouched", () => {
    const prop = propTable([[4, 1, 0x0001]])
    const before = Buffer.from(prop)
    expect(clearPropMirroring(prop)).toBe(0)
    expect(prop).toEqual(before)
  })
})

describe("patchQcfFont", () => {
  it("rewrites the WOFF2 stream with the mirroring cleared", () => {
    const font = woff2WithTable(55, propTable([[7, 7, 0x110b]]))
    const { font: patched, mirrored, anchored, morx } = patchQcfFont(font)
    expect(mirrored).toBe(1)
    expect(anchored).toBe(0)
    expect(morx).toBe(0)
    const size = patched.readUInt32BE(20)
    expect(patched.readUInt32BE(8)).toBe(patched.length)
    const stream = Buffer.from(brotliDecompressSync(patched.subarray(50, 50 + size)))
    expect(valuesOf(stream)).toEqual([0x000b])
  })

  it("rewrites the WOFF2 stream with the AAT morx chains dropped", () => {
    const font = woff2WithTable(53, morxTable(1))
    const { font: patched, mirrored, anchored, morx } = patchQcfFont(font)
    expect(mirrored).toBe(0)
    expect(anchored).toBe(0)
    expect(morx).toBe(1)
    const size = patched.readUInt32BE(20)
    const stream = Buffer.from(brotliDecompressSync(patched.subarray(50, 50 + size)))
    expect(stream.readUInt16BE(0)).toBe(2)
    expect(stream.readUInt32BE(4)).toBe(0)
  })

  it("returns the original buffer when nothing is mirrored", () => {
    const font = woff2WithTable(55, propTable([[7, 7, 0x0001]]))
    expect(patchQcfFont(font).font).toBe(font)
  })
})
