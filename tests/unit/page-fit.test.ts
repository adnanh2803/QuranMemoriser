import { describe, expect, it } from "vitest"
import {
  baseFactorForWidth,
  CENTRED_FIRST_PAGE,
  CENTRED_LAST_PAGE,
  centreBelowForPage,
  COMPACT_LINE_RATIO,
  DEFAULT_LINE_RATIO,
  fitStateFor,
  gridExtrasEm,
  isHeightBound,
  pageFitFontSize,
  SHEET_OVERHEAD_PX,
} from "../../src/lib/features/mushaf/model/page-fit"

const FIT_BODY = 19.76
const GRID_HEIGHT = 15 * 1.6
const OVERHEAD = SHEET_OVERHEAD_PX

describe("pageFitFontSize", () => {
  it("uses a tighter measure and larger glyphs on a phone", () => {
    const size = pageFitFontSize({ width: 390, height: 788, fitBody: FIT_BODY })
    expect(size).toBeCloseTo(390 / (FIT_BODY * 0.64), 1)
    expect(size).toBeGreaterThan(390 / (FIT_BODY * 0.73))
    expect(size * GRID_HEIGHT).toBeLessThan(788 - OVERHEAD)
  })

  it("caps the size by stage height on a tablet", () => {
    const size = pageFitFontSize({ width: 768, height: 968, fitBody: FIT_BODY })
    expect(size).toBeCloseTo((968 - OVERHEAD) / GRID_HEIGHT, 1)
    expect(size * GRID_HEIGHT + OVERHEAD).toBeLessThanOrEqual(968)
  })

  it("caps the size by stage height on a desktop window", () => {
    const size = pageFitFontSize({ width: 1440, height: 844, fitBody: FIT_BODY })
    expect(size).toBeCloseTo((844 - OVERHEAD) / GRID_HEIGHT, 1)
    expect(size * GRID_HEIGHT + OVERHEAD).toBeLessThanOrEqual(844)
  })

  it("spends the whole stage on the page, with no bar above the grid", () => {
    // The toolbar and the docks float over the page, so the only height outside
    // the grid is the sheet's own folio: no running head is reserved.
    const size = pageFitFontSize({ width: 768, height: 968, fitBody: FIT_BODY })
    const behindBar = pageFitFontSize({ width: 768, height: 968 - 56, fitBody: FIT_BODY })
    expect(size * GRID_HEIGHT).toBeCloseTo(968 - OVERHEAD, 1)
    expect(size).toBeGreaterThan(behindBar)
  })

  it("never lets the scale push a line past the measure", () => {
    const size = pageFitFontSize({ width: 768, height: 2000, fitBody: FIT_BODY, scale: 5 })
    expect(size).toBeLessThanOrEqual(768 / (FIT_BODY * 0.73))
  })

  it("clamps the scale at its lower bound", () => {
    const size = pageFitFontSize({ width: 768, height: 2000, fitBody: FIT_BODY, scale: 0.1 })
    expect(size).toBeCloseTo((640 / (FIT_BODY * 0.73)) * 0.85, 1)
  })

  it("reserves room for the basmalah breathing space", () => {
    const size = pageFitFontSize({
      width: 1440,
      height: 844,
      fitBody: FIT_BODY,
      extraEm: 1.2,
    })
    expect(size).toBeCloseTo((844 - OVERHEAD) / (GRID_HEIGHT + 1.2), 1)
  })

  it("returns zero until the measurements are usable", () => {
    expect(pageFitFontSize({ width: 0, height: 800, fitBody: FIT_BODY })).toBe(0)
    expect(pageFitFontSize({ width: 400, height: -1, fitBody: FIT_BODY })).toBe(0)
    expect(pageFitFontSize({ width: 400, height: 800, fitBody: 0 })).toBe(0)
  })
})

describe("isHeightBound", () => {
  it("leaves tall phones on the print's line grid", () => {
    expect(isHeightBound({ width: 390, height: 788, fitBody: FIT_BODY })).toBe(false)
  })

  it("spots short phones where height, not the measure, limits the type", () => {
    // A 375 × 667 phone keeps 3.5rem at the bottom for its floating docks.
    expect(isHeightBound({ width: 375, height: 611, fitBody: FIT_BODY })).toBe(true)
    expect(isHeightBound({ width: 360, height: 584, fitBody: FIT_BODY })).toBe(true)
  })

  it("uses the tighter grid to reclaim height on a short phone", () => {
    const input = { width: 375, height: 611, fitBody: FIT_BODY }
    const standard = pageFitFontSize({ ...input, lineRatio: DEFAULT_LINE_RATIO })
    const compact = pageFitFontSize({ ...input, lineRatio: COMPACT_LINE_RATIO })
    expect(compact).toBeCloseTo((611 - OVERHEAD) / (15 * COMPACT_LINE_RATIO), 1)
    expect(compact).toBeGreaterThan(standard)
  })
})

describe("baseFactorForWidth", () => {
  it("tightens the measure below the mobile breakpoint only", () => {
    expect(baseFactorForWidth(390)).toBe(0.64)
    expect(baseFactorForWidth(639)).toBe(0.64)
    expect(baseFactorForWidth(640)).toBe(0.73)
    expect(baseFactorForWidth(1440)).toBe(0.73)
  })
})

describe("centreBelowForPage", () => {
  it("centres every opening line, even when a reader word gap widens it", () => {
    expect(centreBelowForPage(CENTRED_FIRST_PAGE - 1, 0.55)).toBe(1)
    expect(centreBelowForPage(CENTRED_FIRST_PAGE, 0.55)).toBe(1)
  })

  it("centres the last folios, where the short surahs keep their own gaps", () => {
    expect(centreBelowForPage(CENTRED_LAST_PAGE, 0.55)).toBe(1)
    expect(centreBelowForPage(604, 0.55)).toBe(1)
  })

  it("keeps the print's threshold between them, for a closing line", () => {
    expect(centreBelowForPage(3, 0.55)).toBe(0.55)
    expect(centreBelowForPage(554, 0.55)).toBe(0.55)
    expect(centreBelowForPage(CENTRED_LAST_PAGE - 1, 0.55)).toBe(0.55)
  })
})

describe("gridExtrasEm", () => {
  const words = (line: number) => ({ kind: "words" as const, line, words: [] })
  const basmalah = (line: number) => ({ kind: "basmalah" as const, line, glyphs: " glyphs " })

  it("counts only basmalahs followed by an ayah line", () => {
    const lines = [basmalah(1), words(2), basmalah(3), words(4), basmalah(5)]
    expect(gridExtrasEm(lines)).toBeCloseTo(0.6, 5)
    expect(gridExtrasEm([words(1), basmalah(2)])).toBe(0)
  })
})

describe("fitStateFor", () => {
  const words = (line: number) => ({ kind: "words" as const, line, words: [] })

  it("uses the roomy grid on a tall phone", () => {
    const state = fitStateFor({ width: 390, height: 844, fitBody: FIT_BODY }, [words(1)])
    expect(state.lineRatio).toBe(DEFAULT_LINE_RATIO)
    expect(state.fontSize).toBeGreaterThan(26)
  })

  it("honours a reader-chosen line ratio instead of the automatic one", () => {
    const input = { width: 375, height: 611, fitBody: FIT_BODY }
    expect(fitStateFor(input, [words(1)]).lineRatio).toBe(COMPACT_LINE_RATIO)
    const chosen = fitStateFor({ ...input, lineRatioPreference: 1.8 }, [words(1)])
    expect(chosen.lineRatio).toBe(1.8)
    expect(chosen.fontSize).toBeCloseTo(pageFitFontSize({ ...input, lineRatio: 1.8 }), 5)
  })
})

describe("reader word spacing", () => {
  it("widens the line budget so the words still fit the measure", () => {
    const input = { width: 768, height: 2000, fitBody: FIT_BODY }
    const plain = pageFitFontSize(input)
    const gapped = pageFitFontSize({ ...input, wordGapEm: 0.5 })
    expect(gapped).toBeLessThan(plain)
    expect(gapped).toBeCloseTo(768 / (FIT_BODY * 0.73 + 0.5 * 11), 1)
  })

  it("keeps a phone page inside its stage after the gap shrinks the type", () => {
    const input = { width: 390, height: 844, fitBody: FIT_BODY }
    const gapped = pageFitFontSize({ ...input, wordGapEm: 0.5 })
    expect(gapped).toBeLessThan(pageFitFontSize(input))
    expect(gapped * 15 * 1.6 + OVERHEAD).toBeLessThanOrEqual(844)
  })
})
