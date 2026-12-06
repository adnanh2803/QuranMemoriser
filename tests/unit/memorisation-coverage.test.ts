import { describe, expect, it } from "vitest"
import { type SurahSummary, verseKey } from "../../src/lib/domain/schemas"
import type { MemorisationMark } from "../../src/lib/features/memorisation/data/memorisation-repository"
import {
  computeCoverage,
  coveragePercent,
  verseWordCounts,
} from "../../src/lib/features/memorisation/model/memorisation-coverage"

function surah(number: number, verseCount: number): SurahSummary {
  return {
    surah: number,
    name: `Surah ${number}`,
    arabicName: "سورة",
    transliteration: "Surah",
    englishName: "Surah",
    revelation: "makkah",
    revelationOrder: number,
    verseCount,
    bismillahPre: true,
    firstPage: 1,
    lastPage: 604,
  }
}

function mark(
  startSurah: number,
  startAyah: number,
  startWord: number,
  endSurah: number,
  endAyah: number,
  endWord: number,
): MemorisationMark {
  return {
    start: { surah: startSurah, ayah: startAyah, word: startWord },
    end: { surah: endSurah, ayah: endAyah, word: endWord },
    grade: "good",
    stage: 0,
    dueOn: null,
    learnedOn: null,
    checkedOn: null,
    lapses: 0,
  }
}

describe("verseWordCounts", () => {
  it("drops the verse-end medallion from each verse's slots", () => {
    const counts = verseWordCounts([surah(1, 2)], (key) => (key === verseKey(1, 1) ? 5 : 3))
    expect(counts).toEqual([4, 2])
  })

  it("counts an unresolved verse as no words", () => {
    expect(verseWordCounts([surah(1, 2)], () => undefined)).toEqual([0, 0])
  })
})

describe("computeCoverage", () => {
  it("reports a fully marked surah as complete", () => {
    const report = computeCoverage([surah(1, 2)], [3, 2], [mark(1, 1, 1, 1, 2, 3)])
    expect(report.overall).toEqual({ memorised: 5, total: 5, ratio: 1 })
    expect(coveragePercent(report.bySurah.get(1))).toBe(100)
  })

  it("clamps a medallion-ending run to the verse's last word", () => {
    // 1:1 has three words and a medallion; word 4 is the medallion.
    const report = computeCoverage([surah(1, 1)], [3], [mark(1, 1, 1, 1, 1, 4)])
    expect(report.overall).toEqual({ memorised: 3, total: 3, ratio: 1 })
  })

  it("counts only the words a partial verse covers", () => {
    const report = computeCoverage([surah(1, 2)], [3, 2], [mark(1, 1, 2, 1, 1, 3)])
    expect(report.overall.memorised).toBe(2)
    expect(coveragePercent(report.overall)).toBe(40)
  })

  it("counts an overlapping run once", () => {
    const report = computeCoverage(
      [surah(1, 1)],
      [5],
      [mark(1, 1, 1, 1, 1, 3), mark(1, 1, 2, 1, 1, 4)],
    )
    expect(report.overall).toEqual({ memorised: 4, total: 5, ratio: 0.8 })
  })

  it("joins runs that meet across verses", () => {
    const report = computeCoverage(
      [surah(1, 2)],
      [2, 3],
      [mark(1, 1, 1, 1, 1, 3), mark(1, 2, 1, 1, 2, 2)],
    )
    expect(report.overall).toEqual({ memorised: 4, total: 5, ratio: 0.8 })
  })

  it("rolls marks up across surahs without touching the rest", () => {
    const report = computeCoverage(
      [surah(1, 1), surah(2, 2)],
      [2, 3, 4],
      [mark(1, 1, 1, 1, 1, 3)],
    )
    expect(coveragePercent(report.bySurah.get(1))).toBe(100)
    expect(coveragePercent(report.bySurah.get(2))).toBe(0)
    expect(report.overall).toEqual({ memorised: 2, total: 9, ratio: 2 / 9 })
  })

  it("leaves surahs without resolved words out of the totals", () => {
    const report = computeCoverage([surah(1, 1), surah(2, 1)], [2, 0], [])
    expect(report.bySurah.has(2)).toBe(false)
    expect(report.overall).toEqual({ memorised: 0, total: 2, ratio: 0 })
  })

  it("ignores a mark outside the surah index", () => {
    const report = computeCoverage([surah(1, 1)], [4], [mark(3, 1, 1, 3, 1, 2)])
    expect(report.overall).toEqual({ memorised: 0, total: 4, ratio: 0 })
  })

  it("reports no coverage at all when nothing has words", () => {
    const report = computeCoverage([surah(1, 1)], [0], [])
    expect(report.overall).toEqual({ memorised: 0, total: 0, ratio: 0 })
    expect(coveragePercent(report.overall)).toBeUndefined()
  })
})

describe("coveragePercent", () => {
  it("rounds to whole percent and skips empty coverage", () => {
    expect(coveragePercent({ memorised: 1, total: 4, ratio: 0.25 })).toBe(25)
    expect(coveragePercent({ memorised: 1, total: 3, ratio: 1 / 3 })).toBe(33)
    expect(coveragePercent({ memorised: 0, total: 0, ratio: 0 })).toBeUndefined()
    expect(coveragePercent(undefined)).toBeUndefined()
  })
})
