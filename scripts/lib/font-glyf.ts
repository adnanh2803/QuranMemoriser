/**
 * Repair degenerate contours that make a browser drop a whole QCF word glyph.
 *
 * A handful of QCF v1 word glyphs carry stray one- or two-point contours.
 * Normalizing every short contour containing an off-curve point fixes the
 * blank glyphs; the narrower all-off-curve-only check did not. Painting every
 * glyph of all 604 shipped page fonts in both WebKit and Chromium shows three
 * victims, one word each (pages 302, 472 and 566, where يَكْتُبُونَ / 68:47 is
 * U+FB7D on page 566).
 *
 * A contour of fewer than three points encloses no area. The successful font
 * probe normalized every such contour that contained an off-curve point, not
 * only contours whose points were all off-curve; the narrower all-off-only
 * check left the reported word blank. Clearing the off-curve bits is
 * ink-neutral for these degenerate contours and preserves all coordinates.
 *
 * The patch works on the WOFF2 *transformed* `glyf` stream (ISO/IEC 14496-22
 * / W3C WOFF2 §5.1), where each point owns one flag byte whose top bit set
 * means "off-curve"; clearing that bit leaves every coordinate, point count
 * and contour boundary byte intact.
 */

const HEADER_SIZE = 36
const OFF_CURVE = 0x80
/** Contours with fewer points than this enclose no area. */
const MIN_AREA_POINTS = 3

function read255UInt16(view: DataView, at: number): { value: number; next: number } {
  const code = view.getUint8(at)
  if (code === 253) return { value: view.getUint16(at + 1), next: at + 3 }
  if (code === 255) return { value: view.getUint8(at + 1) + 253, next: at + 2 }
  if (code === 254) return { value: view.getUint8(at + 1) + 506, next: at + 2 }
  return { value: code, next: at + 1 }
}

/**
 * Make every point of each contour of fewer than three points on-curve when
 * it contains any off-curve point. Returns the number of contours changed.
 */
export function anchorDegenerateContours(glyf: Uint8Array): number {
  const view = new DataView(glyf.buffer, glyf.byteOffset, glyf.byteLength)
  const numGlyphs = view.getUint16(4)
  const nContourSize = view.getUint32(8)
  const nPointsSize = view.getUint32(12)
  const flagSize = view.getUint32(16)
  if (nContourSize !== numGlyphs * 2) throw new Error("glyf: bad nContour stream size")

  let pointsAt = HEADER_SIZE + nContourSize
  let flagAt = pointsAt + nPointsSize
  const flagEnd = flagAt + flagSize
  let changed = 0
  for (let glyph = 0; glyph < numGlyphs; glyph++) {
    const contours = view.getInt16(HEADER_SIZE + glyph * 2)
    for (let c = 0; c < contours; c++) {
      const points = read255UInt16(view, pointsAt)
      pointsAt = points.next
      const count = points.value
      if (flagAt + count > flagEnd) throw new Error("glyf: flag stream overrun")
      if (count > 0 && count < MIN_AREA_POINTS) {
        let hasOffCurve = false
        for (let p = 0; p < count; p++) {
          if (((glyf[flagAt + p] ?? 0) & OFF_CURVE) !== 0) hasOffCurve = true
        }
        if (hasOffCurve) {
          // A mixed short contour can also keep its whole glyph from painting;
          // normalize every point, matching the verified anchor-all variant.
          for (let p = 0; p < count; p++) {
            glyf[flagAt + p] = (glyf[flagAt + p] ?? 0) & ~OFF_CURVE
          }
          changed++
        }
      }
      flagAt += count
    }
  }
  return changed
}
