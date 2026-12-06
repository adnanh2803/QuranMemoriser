import { describe, expect, it } from "vitest"
import {
  clampLineRatio,
  clampWordGap,
  DEFAULT_TYPOGRAPHY,
  loadTypography,
  MAX_LINE_RATIO,
  MAX_WORD_GAP_EM,
  MIN_LINE_RATIO,
  parseTypography,
  saveTypography,
  TYPOGRAPHY_KEY,
  typographyStyle,
} from "../../src/lib/features/mushaf/model/typography"

describe("parseTypography", () => {
  it("falls back to the print for missing or malformed data", () => {
    expect(parseTypography(null)).toEqual(DEFAULT_TYPOGRAPHY)
    expect(parseTypography("not json")).toEqual(DEFAULT_TYPOGRAPHY)
    expect(parseTypography("null")).toEqual(DEFAULT_TYPOGRAPHY)
    expect(parseTypography("42")).toEqual(DEFAULT_TYPOGRAPHY)
  })

  it("clamps a stored ratio and gap into range", () => {
    const parsed = parseTypography('{"lineRatio":1.63,"wordGapEm":0.77,"align":"center"}')
    expect(parsed.lineRatio).toBe(1.65)
    expect(parsed.wordGapEm).toBe(MAX_WORD_GAP_EM)
    expect(parsed.align).toBe("center")
  })

  it("keeps only known alignments and numbers", () => {
    const parsed = parseTypography('{"lineRatio":"wide","wordGapEm":null,"align":"sideways"}')
    expect(parsed).toEqual(DEFAULT_TYPOGRAPHY)
  })
})

describe("clampLineRatio", () => {
  it("keeps the ratio inside the reader's range", () => {
    expect(clampLineRatio(1.2)).toBe(MIN_LINE_RATIO)
    expect(clampLineRatio(2.4)).toBe(MAX_LINE_RATIO)
  })

  it("snaps to the panel's step without float noise", () => {
    expect(clampLineRatio(1.63)).toBe(1.65)
    expect(clampLineRatio(1.7000000000000002)).toBe(1.7)
  })
})

describe("clampWordGap", () => {
  it("keeps the gap between print and the maximum", () => {
    expect(clampWordGap(-1)).toBe(0)
    expect(clampWordGap(0.77)).toBe(MAX_WORD_GAP_EM)
  })

  it("snaps to the panel's step", () => {
    expect(clampWordGap(0.12)).toBe(0.1)
    expect(clampWordGap(0.34)).toBe(0.35)
  })
})

describe("typography storage", () => {
  it("round-trips through localStorage", () => {
    saveTypography({ lineRatio: 1.7, wordGapEm: 0.2, align: "center", sizeScale: 1.3 })
    expect(loadTypography()).toEqual({
      lineRatio: 1.7,
      wordGapEm: 0.2,
      align: "center",
      sizeScale: 1.3,
    })
  })

  it("does not trust a hand-edited key", () => {
    localStorage.setItem(TYPOGRAPHY_KEY, '{"lineRatio":9,"wordGapEm":9,"align":"x"}')
    expect(loadTypography()).toEqual({
      lineRatio: MAX_LINE_RATIO,
      wordGapEm: MAX_WORD_GAP_EM,
      align: "justify",
    })
  })
})

describe("typographyStyle", () => {
  it("writes the alignment and gap the sheet reads", () => {
    const fitted = { lineRatio: 1.6, wordGapEm: 0.3, align: "justify" } as const
    expect(typographyStyle(fitted)).toBe("--m-line-justify:space-between;--m-word-gap:0.3em;")
    expect(typographyStyle({ ...fitted, align: "center", wordGapEm: 0 })).toBe(
      "--m-line-justify:center;--m-word-gap:0em;",
    )
  })
})
