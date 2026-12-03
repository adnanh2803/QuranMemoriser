/**
 * Strip the AAT-only tables that make Core Text diverge in the QCF page fonts.
 *
 * The KFGQPC QCF v1 page fonts are whole-word fonts — one glyph per printed
 * word, with no shaping expected — but they still carry three Apple AAT tables
 * of the letter font they were cut from. Core Text applies those tables to the
 * private-use word glyphs; HarfBuzz ignores them, which is why Chromium and
 * Android render the pages correctly and iOS/macOS Safari do not.
 *
 * - `prop` still carries the bracket metadata of the ASCII-named slots the
 *   fonts were built on: a handful of word glyphs (`braceleft`, `backslash`,
 *   `asciicircum`, ...) are flagged "mirrored" with a complement glyph one
 *   or two slots away, and Core Text draws the complement instead, so those
 *   words paint as a different word (often a tiny waqf mark, or a full word
 *   stacked over its neighbour). Page 554 swaps eight words this way
 *   (FB58/FB59, FB6C/FB6E, FB8B/FB8D, FBAB/FBAD); pages 105, 237, 270 and
 *   552 are hit too. The glyphs are whole words, never brackets, so clearing
 *   the mirror bit and complement offset is lossless.
 * - `morx` still carries the letter font's metamorphosis chains (7 KB on page
 *   566), and a caught lookup substitutes or drops a word. The chains are
 *   replaced with none, which is what a whole-word font needs.
 * - A short `glyf` contour containing off-curve points can leave the glyph
 *   with no outline to rasterize, so browsers paint it as nothing. Every point
 *   in such a contour is made on-curve. This, not the AAT tables, is what
 *   blanked يَكْتُبُونَ (68:47, FB7D) on page 566 — see font-glyf.ts.
 *
 * Every other table, and every font without these leftovers, is left
 * byte-for-byte intact.
 */
import { brotliCompressSync, brotliDecompressSync, constants } from "node:zlib"

import { anchorDegenerateContours } from "./font-glyf.ts"
import { neutralizeMorx } from "./font-morx.ts"

const WOFF2_SIGNATURE = 0x774f4632 // "wOF2"
const HEADER_SIZE = 48
/** Index of `prop` in the WOFF2 known-tag table. */
const KNOWN_TAG_PROP = 55
const KNOWN_TAG_MORX = 53
const KNOWN_TAG_GLYF = 10
const KNOWN_TAG_LOCA = 11
/** AAT prop: 0x1000 = mirrored in RTL, 0x0F00 = signed complement offset. */
const MIRROR_BITS = 0x1f00

interface TableEntry {
  knownTag: number
  /** Bytes the table occupies in the decompressed stream. */
  streamLength: number
  /** Whether the stream holds the WOFF2-transformed form of the table. */
  transformed: boolean
}

function readBase128(view: DataView, at: number): { value: number; next: number } {
  let value = 0
  for (let i = 0; i < 5; i++) {
    const byte = view.getUint8(at + i)
    value = value * 128 + (byte & 0x7f)
    if ((byte & 0x80) === 0) return { value, next: at + i + 1 }
  }
  throw new Error("woff2: UIntBase128 longer than 5 bytes")
}

function readDirectory(view: DataView, numTables: number): { tables: TableEntry[]; end: number } {
  const tables: TableEntry[] = []
  let at = HEADER_SIZE
  for (let t = 0; t < numTables; t++) {
    const flags = view.getUint8(at)
    at += 1
    const knownTag = flags & 0x3f
    if (knownTag === 63) at += 4 // explicit tag
    const transform = (flags >> 6) & 0x03
    const orig = readBase128(view, at)
    at = orig.next
    const isGlyfLoca = knownTag === KNOWN_TAG_GLYF || knownTag === KNOWN_TAG_LOCA
    const transformed = isGlyfLoca ? transform === 0 : transform !== 0
    let streamLength = orig.value
    if (transformed) {
      const length = readBase128(view, at)
      at = length.next
      streamLength = length.value
    }
    tables.push({ knownTag, streamLength, transformed })
  }
  return { tables, end: at }
}

/**
 * Clear the mirror flag and complement offset of every glyph in an AAT
 * `prop` table (version 2/3, lookup format 2 — the only shape QCF uses).
 * Returns the number of segments changed; the table is edited in place.
 */
export function clearPropMirroring(prop: Uint8Array): number {
  const view = new DataView(prop.buffer, prop.byteOffset, prop.byteLength)
  if (prop.byteLength < 10) return 0
  const format = view.getUint16(4)
  if (format === 0) return 0
  let changed = 0
  const clear = (at: number): void => {
    const value = view.getUint16(at)
    if ((value & MIRROR_BITS) !== 0) {
      view.setUint16(at, value & ~MIRROR_BITS)
      changed++
    }
  }
  clear(6) // default properties
  const lookupFormat = view.getUint16(8)
  if (lookupFormat !== 2) {
    throw new Error(`prop: unsupported lookup format ${lookupFormat}`)
  }
  const unitSize = view.getUint16(10)
  const nUnits = view.getUint16(12)
  const first = 20 // after lookup format + 10-byte binary-search header
  for (let unit = 0; unit < nUnits; unit++) {
    const at = first + unit * unitSize
    if (view.getUint16(at) === 0xffff) continue // terminator segment
    clear(at + 4)
  }
  return changed
}

/** What {@link patchQcfFont} changed in one font. */
export interface QcfFontPatch {
  font: Buffer
  /** `prop` segments whose mirror flag was cleared. */
  mirrored: number
  /** Degenerate short contours normalized on-curve (see font-glyf.ts). */
  anchored: number
  /** AAT `morx` tables whose chains were replaced with none. */
  morx: number
}

/**
 * Return the font with its AAT leftovers neutralised and its degenerate
 * contours anchored, or the original buffer untouched when none applies.
 */
export function patchQcfFont(font: Buffer): QcfFontPatch {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength)
  if (view.getUint32(0) !== WOFF2_SIGNATURE) throw new Error("not a WOFF2 font")
  const numTables = view.getUint16(12)
  const compressedSize = view.getUint32(20)
  const metaLength = view.getUint32(32)
  const privLength = view.getUint32(44)
  if (metaLength !== 0 || privLength !== 0) {
    throw new Error("woff2: metadata/private blocks are not supported")
  }

  const { tables, end } = readDirectory(view, numTables)
  const stream = Buffer.from(brotliDecompressSync(font.subarray(end, end + compressedSize)))
  let offset = 0
  let mirrored = 0
  let anchored = 0
  let morx = 0
  for (const table of tables) {
    const bytes = stream.subarray(offset, offset + table.streamLength)
    if (table.knownTag === KNOWN_TAG_PROP) mirrored += clearPropMirroring(bytes)
    if (table.knownTag === KNOWN_TAG_MORX && neutralizeMorx(bytes)) morx++
    if (table.knownTag === KNOWN_TAG_GLYF && table.transformed) {
      anchored += anchorDegenerateContours(bytes)
    }
    offset += table.streamLength
  }
  if (mirrored === 0 && anchored === 0 && morx === 0) return { font, mirrored, anchored, morx }

  const compressed = brotliCompressSync(stream, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_SIZE_HINT]: stream.length,
    },
  })
  const unpadded = end + compressed.length
  const total = unpadded + ((4 - (unpadded % 4)) % 4)
  const out = Buffer.alloc(total)
  font.copy(out, 0, 0, end)
  compressed.copy(out, end)
  out.writeUInt32BE(total, 8)
  out.writeUInt32BE(compressed.length, 20)
  return { font: out, mirrored, anchored, morx }
}
