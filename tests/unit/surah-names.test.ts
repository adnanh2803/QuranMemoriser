import { describe, expect, it } from "vitest"
import { SURAH_WORD, surahNameGlyph } from "../../src/lib/features/mushaf/model/surah-names"

describe("SURAH_WORD", () => {
  it("is the ornamental سورة glyph at U+E000", () => {
    expect(SURAH_WORD).toBe(String.fromCodePoint(0xe000))
  })
})

describe("surahNameGlyph", () => {
  it("maps surah 1 to U+E001", () => {
    expect(surahNameGlyph(1)).toBe(String.fromCodePoint(0xe001))
  })

  it("maps surah 4 to U+E004", () => {
    expect(surahNameGlyph(4)).toBe(String.fromCodePoint(0xe004))
  })

  it("maps surah 10 to U+E010", () => {
    expect(surahNameGlyph(10)).toBe(String.fromCodePoint(0xe010))
  })

  it("maps surah 114 to U+E114", () => {
    expect(surahNameGlyph(114)).toBe(String.fromCodePoint(0xe114))
  })

  it("pads single-digit surahs to three hex digits", () => {
    expect(surahNameGlyph(7)).toBe(String.fromCodePoint(0xe007))
  })

  it("is deterministic across calls", () => {
    expect(surahNameGlyph(2)).toBe(surahNameGlyph(2))
    expect(surahNameGlyph(99)).toBe(surahNameGlyph(99))
  })
})
