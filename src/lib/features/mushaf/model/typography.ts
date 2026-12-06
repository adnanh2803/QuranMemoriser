/**
 * Reader-chosen sheet typography.
 *
 * The printed page keeps its fixed grid: line spacing is a ratio of the type
 * size, word spacing is extra space between printed words, and alignment only
 * chooses between the print's justified measure and a centred one. Values are
 * clamped here, at the storage boundary, so a hand-edited setting can never
 * break the fit or the settle pass.
 */

export const TYPOGRAPHY_KEY = "qm.typography"

export const MIN_LINE_RATIO = 1.5
export const MAX_LINE_RATIO = 1.9
export const LINE_RATIO_STEP = 0.05

export const MAX_WORD_GAP_EM = 0.5
export const WORD_GAP_STEP = 0.05

/** The print size the stage fits is the floor: the page is never shrunk. */
export const MIN_SIZE_SCALE = 1
export const MAX_SIZE_SCALE = 1.7
export const SIZE_STEP = 0.1

export type SheetAlign = "justify" | "center"

export interface SheetTypography {
  /** null keeps the automatic ratio (1.6, or 1.5 on a height-bound stage). */
  lineRatio: number | null
  /** Extra space between words, in em. Zero is the print's own spacing. */
  wordGapEm: number
  /** Justify the measure, or centre every printed line. */
  align: SheetAlign
  /**
   * The print's fitted size, scaled. One is the size the stage fits exactly;
   * above it the page is larger than the screen and is dragged to be read.
   */
  sizeScale: number
}

export const DEFAULT_TYPOGRAPHY: Readonly<SheetTypography> = Object.freeze({
  lineRatio: null,
  wordGapEm: 0,
  align: "justify",
  sizeScale: 1,
})

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Round to a step without leaving 1.5000000000000002 in storage. */
function snap(value: number, step: number): number {
  return Number((Math.round(value / step) * step).toFixed(2))
}

export function clampLineRatio(value: number): number {
  return snap(clamp(value, MIN_LINE_RATIO, MAX_LINE_RATIO), LINE_RATIO_STEP)
}

export function clampWordGap(value: number): number {
  return snap(clamp(value, 0, MAX_WORD_GAP_EM), WORD_GAP_STEP)
}

export function clampSizeScale(value: number): number {
  return snap(clamp(value, MIN_SIZE_SCALE, MAX_SIZE_SCALE), SIZE_STEP)
}

/** A full setting with every value inside its range. */
export function normalizeTypography(value: SheetTypography): SheetTypography {
  const ratio = value.lineRatio
  const gap = value.wordGapEm
  const scale = value.sizeScale
  return {
    lineRatio: ratio === null || !Number.isFinite(ratio) ? null : clampLineRatio(ratio),
    wordGapEm: Number.isFinite(gap) ? clampWordGap(gap) : 0,
    align: value.align === "center" ? "center" : "justify",
    sizeScale: Number.isFinite(scale) ? clampSizeScale(scale) : 1,
  }
}

export function serializeTypography(value: SheetTypography): string {
  return JSON.stringify(normalizeTypography(value))
}

/** Parse a stored setting, falling back to the print for anything invalid. */
export function parseTypography(raw: string | null): SheetTypography {
  if (!raw) return { ...DEFAULT_TYPOGRAPHY }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ...DEFAULT_TYPOGRAPHY }
  }
  if (typeof parsed !== "object" || parsed === null) return { ...DEFAULT_TYPOGRAPHY }
  const record = parsed as Record<string, unknown>
  const ratio = record.lineRatio
  const gap = record.wordGapEm
  const scale = record.sizeScale
  return normalizeTypography({
    lineRatio: typeof ratio === "number" && Number.isFinite(ratio) ? ratio : null,
    wordGapEm: typeof gap === "number" && Number.isFinite(gap) ? gap : 0,
    align: record.align === "center" ? "center" : "justify",
    sizeScale: typeof scale === "number" && Number.isFinite(scale) ? scale : 1,
  })
}

export function loadTypography(): SheetTypography {
  if (typeof localStorage === "undefined") return { ...DEFAULT_TYPOGRAPHY }
  return parseTypography(localStorage.getItem(TYPOGRAPHY_KEY))
}

export function saveTypography(value: SheetTypography): void {
  if (typeof localStorage === "undefined") return
  localStorage.setItem(TYPOGRAPHY_KEY, serializeTypography(value))
}

/**
 * Inline values the sheet reads: alignment, the inter-word gap, and the zoom.
 *
 * The zoom scales the whole printed page — its measure included — so the lines
 * keep their printed widths and the reader drags a page that no longer fits.
 */
export function typographyStyle(value: SheetTypography): string {
  const justify = value.align === "center" ? "center" : "space-between"
  const zoom = value.sizeScale === 1 ? "" : `zoom:${value.sizeScale};`
  return `--m-line-justify:${justify};--m-word-gap:${value.wordGapEm}em;${zoom}`
}
