/**
 * Repair degenerate contours that make a browser drop a whole QCF word glyph.
 *
 * A handful of QCF v1 word glyphs carry a stray one- or two-point contour
 * whose points are all off-curve. TrueType fills the gap between consecutive
 * off-curve points with an implied on-curve one, so such a contour encloses no
 * area — but with no on-curve point to start from, a rasterizer has no outline
 * to build and the whole glyph paints as nothing. Both WebKit and Chromium do
 * this; painting every glyph of all 604 shipped page fonts in both engines
 * shows exactly three victims, one word each (pages 302, 472 and 566, where
 * يَكْتُبُونَ / 68:47 is U+FB7D on page 566).
 *
 * A contour of fewer than three points encloses no area, so making all of its
 * points on-curve is ink-neutral: the glyph then paints pixel for pixel what
 * dropping the contour outright produces (measured in both engines). A contour
 * that already has an on-curve point needs nothing — glyphs with a
 * one-on/one-off two-point contour (e.g. FB89 on page 566) already paint — so
 * those are left alone.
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
 * Make every point of each all-off-curve contour of fewer than three points
 * on-curve, in place. Returns the number of contours changed.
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
        let allOff = true
        for (let p = 0; p < count; p++) {
          if ((glyf[flagAt + p] & OFF_CURVE) === 0) allOff = false
        }
        if (allOff) {
          // Anchoring only the first point leaves the rest off-curve, which
          // still has no outline to draw; every point has to come back.
          for (let p = 0; p < count; p++) glyf[flagAt + p] &= ~OFF_CURVE
          changed++
        }
      }
      flagAt += count
    }
  }
  return changed
}
