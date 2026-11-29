/**
 * One type size for every sheet on every screen.
 *
 * The QCF v1 scale (fit.body) says how many ems the widest printed line needs.
 * Width sets the natural size, but the 15-line grid must also fit the visible
 * stage: without a height cap a large window grows the sheet past the clipped
 * page stage and hides the lower ayahs.
 */

import type { MushafLine } from "../../../domain/schemas.ts"

export interface PageFitInput {
  /** Width of the visible page stage, in px. */
  width: number
  /** Height of the visible page stage, in px. */
  height: number
  /** fit.body from meta.json: ems needed by the widest printed line. */
  fitBody: number
  /** Printed line count of the grid. */
  grid?: number
  /** Line height in ems of one type size. */
  lineRatio?: number
  /** Widest measure the design uses before the sheet stretches, in px. */
  referenceWidth?: number
  /** User type-scale preference. */
  scale?: number
  /** Running head and sheet padding outside the grid, in px. */
  overhead?: number
  /** Extra vertical breathing room inside the grid, in ems (basmalah margins). */
  extraEm?: number
}

const MIN_SCALE = 0.85
const MAX_SCALE = 1.7
const MOBILE_BREAKPOINT = 640

/** The print's 15 × 1.6em line grid, tightened only when height is the limit. */
export const DEFAULT_LINE_RATIO = 1.6
export const COMPACT_LINE_RATIO = 1.5

/** Matches --sheet-overhead in styles/layout.css, including the folio. */
export const SHEET_OVERHEAD_PX = 56

/** Breathing room below a basmalah before the first ayah line. */
const BREATHING_EM = 0.3

/** Tighter mobile measures need a lower em budget, so the glyphs read larger. */
const DESKTOP_BASE_FACTOR = 0.82
const MOBILE_BASE_FACTOR = 0.72

/** The em budget available to one printed line at this stage width. */
export function baseFactorForWidth(width: number): number {
  return width < MOBILE_BREAKPOINT ? MOBILE_BASE_FACTOR : DESKTOP_BASE_FACTOR
}

/**
 * The opening folios are printed with every ayah line centred. Their longest
 * line is about 9.4 ems; the threshold is high enough to keep the middle lines
 * centred under either the roomy or the tighter mobile measure. Every later
 * folio is justified, so its words are spread across the full measure with no
 * blank gap at the start of a row. Zero disables centring in `settleLines`.
 */
export function centreBelowForPage(page: number, configured: number): number {
  return page <= 2 ? Math.max(configured, 0.75) : 0
}

/** The type size in px, or 0 when the measurements are not usable yet. */
interface FitLimits {
  widthSize: number
  heightSize: number
}

function fitLimits(input: PageFitInput): FitLimits | null {
  const {
    width,
    height,
    fitBody,
    grid = 15,
    lineRatio = DEFAULT_LINE_RATIO,
    referenceWidth = 640,
    scale = 1.7,
    overhead = SHEET_OVERHEAD_PX,
    extraEm = 0,
  } = input
  if (!(width > 0) || !(height > 0) || !(fitBody > 0)) return null

  const base = fitBody * baseFactorForWidth(width)
  const lines = grid * lineRatio
  if (!(base > 0) || !(lines > 0)) return null

  const boundedScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
  const measure = Math.min(referenceWidth, width)
  return {
    widthSize: Math.min((measure / base) * boundedScale, width / base),
    heightSize: Math.max(0, (height - overhead) / (lines + Math.max(0, extraEm))),
  }
}

export function pageFitFontSize(input: PageFitInput): number {
  const limits = fitLimits(input)
  if (!limits) return 0
  return Math.max(0, Math.min(limits.widthSize, limits.heightSize))
}

/** Whether the stage, not the measure, is keeping the type small. */
export function isHeightBound(input: PageFitInput): boolean {
  const limits = fitLimits(input)
  return limits !== null && limits.heightSize < limits.widthSize
}

/**
 * CSS puts 0.3em between a standalone basmalah and the first printed ayah
 * line. A shared opening keeps its decal full size by tightening its own line
 * spacing, so it needs no type-size reservation. Pages such as 604 open four
 * surahs.
 */
export function gridExtrasEm(lines: readonly MushafLine[]): number {
  let em = 0
  for (let index = 0; index < lines.length; index++) {
    if (lines[index]?.kind === "basmalah" && lines[index + 1]?.kind === "words") {
      em += BREATHING_EM
    }
  }
  return em
}
