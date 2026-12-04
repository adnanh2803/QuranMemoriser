import { describe, expect, it } from "vitest"
import type { MemorisationMark } from "../../src/lib/features/mushaf/data/memorisation-repository"
import { REVIEW_DAYS, dueMarks, isDue } from "../../src/lib/features/mushaf/model/review-schedule"

function mark(ayah: number, status: "learning" | "solid", reviewedOn: string | null): MemorisationMark {
  return {
    start: { surah: 1, ayah, word: 1 },
    end: { surah: 1, ayah, word: 3 },
    status,
    learnedOn: reviewedOn ?? "2026-11-01",
    reviewedOn,
  }
}

const TODAY = "2026-12-03"

describe("isDue", () => {
  it("wants a never-reviewed run", () => {
    expect(isDue(mark(1, "learning", null), TODAY)).toBe(true)
  })

  it("waits a day for a learning run and a week for a solid one", () => {
    expect(REVIEW_DAYS).toEqual({ learning: 1, solid: 7 })
    expect(isDue(mark(1, "learning", "2026-12-02"), TODAY)).toBe(true)
    expect(isDue(mark(1, "learning", TODAY), TODAY)).toBe(false)
    expect(isDue(mark(1, "solid", "2026-11-27"), TODAY)).toBe(false)
    expect(isDue(mark(1, "solid", "2026-11-26"), TODAY)).toBe(true)
  })
})

describe("dueMarks", () => {
  it("puts never-reviewed first, then the longest waiting", () => {
    const marks = [
      mark(1, "learning", "2026-11-20"),
      mark(2, "learning", null),
      mark(3, "solid", "2026-11-01"),
    ]
    expect(dueMarks(marks, TODAY, 5).map((item) => item.start.ayah)).toEqual([2, 3, 1])
  })

  it("cuts the list to the day's allowance", () => {
    const marks = [mark(1, "learning", null), mark(2, "learning", null), mark(3, "learning", null)]
    expect(dueMarks(marks, TODAY, 2)).toHaveLength(2)
    expect(dueMarks(marks, TODAY, 0)).toHaveLength(0)
  })

  it("leaves out what is not due yet", () => {
    const marks = [mark(1, "solid", TODAY), mark(2, "learning", null)]
    expect(dueMarks(marks, TODAY, 5).map((item) => item.start.ayah)).toEqual([2])
  })
})
