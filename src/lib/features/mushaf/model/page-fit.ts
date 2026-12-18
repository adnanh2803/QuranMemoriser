/**
 * One type size for every sheet on every screen.
 *
 * The QCF v1 scale (fit.body) says how many ems the widest printed line needs.
 * Width sets the natural size, but the 15-line grid must also fit the visible
 * stage: without a height cap a large window grows the sheet past the clipped
 * page stage and hides the lower ayahs.
 *
 * The stage is the whole window: the reader's toolbar, title pill and docks
 * float over the page, so the printed block runs from the window's top to its
 * foot. Only the sheet's folio, below the grid, is reserved here.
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
  /** The sheet's folio and padding outside the grid, in px. */
  overhead?: number
  /** Extra vertical breathing room inside the grid, in ems (basmalah margins). */
  extraEm?: number
  /** Extra space between words, in em; it widens the line's em budget. */
  wordGapEm?: number
  /** Reader-chosen line ratio; null/undefined keeps the automatic choice. */
  lineRatioPreference?: number | null
}

const MIN_SCALE = 0.85
const MAX_SCALE = 1.7
const MOBILE_BREAKPOINT = 640

/** The print's 15 × 1.6em line grid, tightened only when height is the limit. */
export const DEFAULT_LINE_RATIO = 1.6
export const COMPACT_LINE_RATIO = 1.5

/** The opening folios centre every printed line, as the print does. */
export const CENTRED_FIRST_PAGE = 2

/** The last folios carry the short surahs: their lines keep their own gaps. */
export const CENTRED_LAST_PAGE = 600

/**
 * Matches --sheet-overhead in styles/layout.css: the folio line below the
 * 15-line grid. The reader's toolbar and docks float over the page, so they are
 * not reserved here.
 */
export const SHEET_OVERHEAD_PX = 24

/** Breathing room below a basmalah before the first ayah line. */
const BREATHING_EM = 0.3

/**
 * The densest printed line (page 554 carries twelve words). A reader-chosen
 * word gap adds one gap between each pair, so the widest line's em budget
 * grows by eleven gaps at most.
 */
export const WIDEST_WORDS_PER_LINE = 12

/** Return the number of inter‑word gaps for a line carrying *wordCount* words. */
export function gapsForWordCount(wordCount: number): number {
  return wordCount > 0 ? Math.max(0, wordCount - 1) : WIDEST_WORDS_PER_LINE - 1
}

/** Larger default text uses tighter measures; keep mirrored in styles/layout.css. */
const DESKTOP_BASE_FACTOR = 0.73
const MOBILE_BASE_FACTOR = 0.64

/** The em budget available to one printed line at this stage width. */
export function baseFactorForWidth(width: number): number {
  return width < MOBILE_BREAKPOINT ? MOBILE_BASE_FACTOR : DESKTOP_BASE_FACTOR
}

/**
 * Which lines centre instead of spreading across the measure. The opening folios
 * and the last folios' short surahs keep the print's own gaps between words;
 * elsewhere a line centres only under the print's own threshold, which catches a
 * surah's closing line. The threshold is 1 on those folios, so every line there
 * is narrower than the measure and a reader gap cannot flip them back to
 * justified. Zero disables centring in `settleLines`.
 */
export function centreBelowForPage(page: number, configured: number): number {
  return page <= CENTRED_FIRST_PAGE || page >= CENTRED_LAST_PAGE
    ? Math.max(configured, 1)
    : configured
}

/** The type size in px, or 0 when the measurements are not usable yet. */
interface FitLimits {
  widthSize: number
  heightSize: number
}

function fitLimits(
  input: PageFitInput,
  maxGapFactor: number = WIDEST_WORDS_PER_LINE - 1,
): FitLimits | null {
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

  const lineEm = fitBody * baseFactorForWidth(width)
  const base = lineEm + Math.max(0, wordGapEm) * maxGapFactor
  const lines = grid * lineRatio
  if (!(base > 0) || !(lines > 0)) return null

  const boundedScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
  const measure = Math.min(referenceWidth, width)
  return {
    widthSize: Math.min((measure / base) * boundedScale, width / base),
    heightSize: Math.max(0, (height - overhead) / (lines + Math.max(0, extraEm))),
  }
}

export function pageFitFontSize(input: PageFitInput & { maxGapFactor?: number }): number {
  const limits = fitLimits(input, input.maxGapFactor ?? WIDEST_WORDS_PER_LINE - 1)
  if (!limits) return 0
  return Math.max(0, Math.min(limits.widthSize, limits.heightSize))
}

/** Whether the stage, not the measure, is keeping the type small. */
export function isHeightBound(input: PageFitInput): boolean {
  const limits = fitLimits(input)
  return limits !== null && limits.heightSize < limits.widthSize
}

/** One pass derives every size a sheet needs from the measured stage and the
 *  actual line word counts on the page.
 *
 * @param input  Reader-chosen typography settings (lineRatio, wordGapEm, etc.)
 * @param lines  The page's line data, as read from the Mushaf source.
 * @returns      Font size and associated scaling values.
 */
export function fitStateFor(
  input: PageFitInput,
  lines: readonly MushafLine[],
): { lineRatio: number; fontSize: number | null } {
  const preferred = input.lineRatioPreference
  const lineRatio =
    typeof preferred === "number" && Number.isFinite(preferred) && preferred > 0
      ? preferred
      : isHeightBound({ ...input, lineRatio: DEFAULT_LINE_RATIO })
        ? COMPACT_LINE_RATIO
        : DEFAULT_LINE_RATIO

  // Compute the maximum gap factor from the actual line word counts.
  // Pages whose lines carry fewer than 12 words (the majority) do not receive
  // an inflated em budget, preventing the "narrow column" effect on phones
  // and the extra space on the right of lines such as page 554-row 4.
  const lineWordCounts = lines.map((line) => {
    if (line.kind === "words" && line.words) {
      return line.words.length
    }
    // Opening/surah/basmalah lines carry no word‑gap budget
    return 0
  })
  const maxGapFactor =
    lineWordCounts.length > 0
      ? Math.max(...lineWordCounts.map(gapsForWordCount))
      : WIDEST_WORDS_PER_LINE - 1

  // Call fitLimits with the dynamically computed gap factor.
  // input.wordGapEm is still available from the original input and will be
  // used by fitLimits to compute the em budget for word gaps.
  const limits = fitLimits(input, maxGapFactor)
  if (!limits) return { lineRatio: DEFAULT_LINE_RATIO, fontSize: 0 }

  const extraEm = gridExtrasEm(lines)
  return { lineRatio, fontSize: pageFitFontSize({ ...input, lineRatio, extraEm }) }
}

/**
 * CSS puts 0.3em between a standalone basmalah and the first printed ayah
 * line, so that margin is reserved in the height budget.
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
