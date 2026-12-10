/**
 * One type size for every line of every sheet, on every screen.
 *
 * The QCF v1 type scale (fit.body) is the printed measure: the widest printed
 * line, in ems of the print's own type size. Fitting that measure to the stage
 * width gives one size for every glyph, so a line's natural width is the width it
 * was printed at. The 15-line grid then needs `lineRatio` ems of that same size
 * per row on every page: a tall stage keeps the print's rows and shows the sheet
 * centred, with the page's own white above and below, and only a stage shorter
 * than the page shrinks the type, keeping every row inside the clipped stage.
 *
 * Sizing the sheet by a tighter em budget than the printed measure made the long
 * lines overflow it and be shrunk back by `settleLines`, while the short lines
 * of the last folios kept the full size: their words read a third larger than
 * the rest of the page and their gaps were spread across the measure.
 *
 * The stage is the whole window: the reader's toolbar and docks float over the
 * page, so nothing of the page's height is spent on a bar above it. Only the
 * sheet's own footer below the grid is reserved, and the reader keeps the
 * window's bottom, below the stage, for the floating player.
 */

import type { MushafLine } from "../../../domain/schemas.ts"

export interface PageFitInput {
  /** Width of the visible page stage, in px. */
  width: number
  /** Height of the visible page stage, in px. */
  height: number
  /** fit.body from meta.json: the printed measure, in ems. */
  fitBody: number
  /** Printed line count of the grid. */
  grid?: number
  /** Line height in ems of one type size. */
  lineRatio?: number
  /** Widest measure the design uses before the sheet stretches, in px. */
  referenceWidth?: number
  /** User type-scale preference. */
  scale?: number
  /** The sheet's footer and bottom padding outside the grid, in px. */
  overhead?: number
  /** Extra vertical breathing room inside the grid, in ems (basmalah margins). */
  extraEm?: number
  /** Extra space between words, in em; it widens the line's em budget. */
  wordGapEm?: number
  /** Reader-chosen line ratio; null/undefined keeps the print's ratio. */
  lineRatioPreference?: number | null
}

const MIN_SCALE = 0.85
const MAX_SCALE = 1.7

/** The print's 15 × 1.6em line grid, which every page keeps. */
export const DEFAULT_LINE_RATIO = 1.6

/** The opening folios centre every printed line, as the print does. */
export const CENTRED_FIRST_PAGE = 2

/** The last folios carry the short surahs: their lines keep their own gaps. */
export const CENTRED_LAST_PAGE = 600

/**
 * Matches --sheet-overhead in styles/layout.css: the sheet's own footer and
 * bottom padding below the 15-line grid. The head is not reserved, since the
 * surah pill and the hidden controls' ellipsis float over the page's top.
 */
export const SHEET_OVERHEAD_PX = 36

/** Breathing room below a basmalah before the first ayah line. */
const BREATHING_EM = 0.3

/**
 * The printed line's own gutter, matching `.m-line.m-ayah`'s 0.15em padding
 * each side: the words of a full line fill the measure less that gutter.
 */
const LINE_GUTTER_EM = 0.3

/**
 * The densest printed line (page 554 carries twelve words). A reader-chosen
 * word gap adds one gap between each pair, so the widest line's em budget
 * grows by eleven gaps at most.
 */
export const WIDEST_WORDS_PER_LINE = 12

/**
 * A stacked opening puts the framed surah name above its basmalah, so it is
 * taller than the line it replaces. Reserving that height keeps the folio on
 * short pages; the decal is scaled back up so it still matches a standard one.
 */
export const STACKED_OPENING_EXTRA_EM = 0.95

/**
 * Matches --sheet-pad-x and --sheet-pad-right in styles/layout.css: the white
 * the sheet keeps at its sides, outside the printed measure. Reserving it here
 * is what keeps a full line exactly at the measure, so it is not shrunk back.
 */
export function sheetGutterPx(width: number): number {
  const side = Math.min(10, Math.max(2, 2 + (width - 640) * 0.015))
  return side * 2 + 6
}

/**
 * Which lines centre instead of spreading across the measure. The opening folios
 * and the last folios' short surahs keep the print's own gaps between words;
 * every folio between them stays justified. The threshold is 1, so every line is
 * narrower than the measure and a reader gap cannot flip those lines back to
 * justified. Zero disables centring in `settleLines`.
 */
export function centreBelowForPage(page: number, configured: number): number {
  return page <= CENTRED_FIRST_PAGE || page >= CENTRED_LAST_PAGE ? Math.max(configured, 1) : 0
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
    wordGapEm = 0,
  } = input
  if (!(width > 0) || !(height > 0) || !(fitBody > 0)) return null

  // The printed measure is the em base itself, less the line's own gutter and
  // widened only by the reader's gaps: every glyph shares the sheet's one size.
  const base = fitBody + LINE_GUTTER_EM + Math.max(0, wordGapEm) * (WIDEST_WORDS_PER_LINE - 1)
  const lines = grid * lineRatio
  if (!(base > 0) || !(lines > 0)) return null

  const boundedScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
  const stage = Math.max(0, width - sheetGutterPx(width))
  const measure = Math.min(referenceWidth, stage)
  return {
    widthSize: Math.min((measure / base) * boundedScale, stage / base),
    heightSize: Math.max(0, (height - overhead) / (lines + Math.max(0, extraEm))),
  }
}

export function pageFitFontSize(input: PageFitInput): number {
  const limits = fitLimits(input)
  if (!limits) return 0
  return Math.max(0, Math.min(limits.widthSize, limits.heightSize))
}

/** Keep a stacked opening's decal at the size it would have without the reserve. */
export function decalScale(baseSize: number | null, reservedSize: number | null): number {
  return baseSize !== null && reservedSize !== null && reservedSize > 0
    ? baseSize / reservedSize
    : 1
}

/**
 * One pass derives every size a sheet needs from the measured stage and the
 * lines the page prints.
 *
 * @param input  Reader-chosen typography settings (lineRatio, wordGapEm, etc.)
 * @param lines  The page's line data, as read from the Mushaf source.
 * @returns      Font size and associated scaling values.
 */
export function fitStateFor(
  input: PageFitInput,
  lines: readonly MushafLine[],
): { lineRatio: number; fontSize: number | null; decalScale: number } {
  const preferred = input.lineRatioPreference
  // The printed page keeps one line grid: a short stage shrinks the type
  // instead of tightening the rows, so the pitch stays the print's own.
  const lineRatio =
    typeof preferred === "number" && Number.isFinite(preferred) && preferred > 0
      ? preferred
      : DEFAULT_LINE_RATIO

  const extraEm = gridExtrasEm(lines)
  const fontSize = pageFitFontSize({ ...input, lineRatio, extraEm })
  return {
    lineRatio,
    fontSize,
    decalScale: decalScale(pageFitFontSize({ ...input, lineRatio }), fontSize),
  }
}

/**
 * CSS puts 0.3em between a standalone basmalah and the first printed ayah
 * line, and a stacked opening occupies more than the one line it replaces.
 * Both must be reserved in the height budget. Pages such as 604 open four
 * surahs; the caller scales shared decals back up so they stay full size.
 */
export function gridExtrasEm(lines: readonly MushafLine[]): number {
  let em = 0
  for (let index = 0; index < lines.length; index++) {
    if (lines[index]?.kind === "basmalah" && lines[index + 1]?.kind === "words") {
      em += BREATHING_EM
    }
    if (lines[index]?.kind === "opening") {
      em += STACKED_OPENING_EXTRA_EM
    }
  }
  return em
}
