import { describe, expect, it } from "vitest"

import { anchorDegenerateContours } from "../../scripts/lib/font-glyf.ts"

const OFF = 0x80

/**
 * A WOFF2 transformed `glyf` stream holding only the streams the patch reads:
 * nContour, nPoints (255UInt16, single-byte values here) and flags.
 */
function transformedGlyf(glyphs: number[][][]): Buffer {
  const nContour = Buffer.alloc(glyphs.length * 2)
  const nPoints: number[] = []
  const flags: number[] = []
  glyphs.forEach((contours, i) => {
    nContour.writeInt16BE(contours.length, i * 2)
    for (const contour of contours) {
      nPoints.push(contour.length)
      flags.push(...contour)
    }
  })
  const header = Buffer.alloc(36)
  header.writeUInt16BE(glyphs.length, 4)
  header.writeUInt32BE(nContour.length, 8)
  header.writeUInt32BE(nPoints.length, 12)
  header.writeUInt32BE(flags.length, 16)
  return Buffer.concat([header, nContour, Buffer.from(nPoints), Buffer.from(flags)])
}

const flagsOf = (glyf: Buffer): number[] => {
  const start = 36 + glyf.readUInt32BE(8) + glyf.readUInt32BE(12)
  return [...glyf.subarray(start, start + glyf.readUInt32BE(16))]
}

describe("anchorDegenerateContours", () => {
  it("makes every point of a short all-off-curve contour on-curve", () => {
    // A normal contour plus a lone two-point off-curve one — the shape that
    // makes U+FB7D on page 566 paint nothing. Anchoring only the first point
    // is not enough: both engines still drop the glyph.
    const glyf = transformedGlyf([
      [
        [0x01, OFF | 0x02, 0x03],
        [OFF | 0x11, OFF | 0x12],
      ],
    ])
    expect(anchorDegenerateContours(glyf)).toBe(1)
    expect(flagsOf(glyf)).toEqual([0x01, OFF | 0x02, 0x03, 0x11, 0x12])
  })

  it("handles single-point contours and skips empty glyphs", () => {
    const glyf = transformedGlyf([[], [[OFF | 0x05]]])
    expect(anchorDegenerateContours(glyf)).toBe(1)
    expect(flagsOf(glyf)).toEqual([0x05])
  })

  it("leaves a contour that already has an on-curve point alone", () => {
    // The four-point circle below is genuine; the two-point contour is the
    // FB89 shape, which already paints.
    const glyf = transformedGlyf([
      [
        [0x01, OFF | 0x02],
        [OFF, OFF, OFF, OFF],
      ],
    ])
    const before = Buffer.from(glyf)
    expect(anchorDegenerateContours(glyf)).toBe(0)
    expect(glyf).toEqual(before)
  })
})
