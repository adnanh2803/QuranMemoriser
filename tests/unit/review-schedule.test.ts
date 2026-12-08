import { describe, expect, it } from "vitest"
import type {
  MarkGrade,
  MemorisationMark,
} from "../../src/lib/features/memorisation/data/memorisation-repository"
import {
  dueMarks,
  isDue,
  reviewFrom,
  surahReview,
} from "../../src/lib/features/memorisation/model/review-schedule"

function mark(ayah: number, grade: MarkGrade, dueOn: string | null): MemorisationMark {
  return {
    start: { surah: 1, ayah, word: 1 },
    end: { surah: 1, ayah, word: 3 },
    grade,
    stage: 0,
    dueOn,
    learnedOn: "2026-11-01",
    checkedOn: null,
    lapses: 0,
  }
}

const TODAY = "2026-12-03"

describe("isDue", () => {
  it("wants a mark saved before the ladder at once", () => {
    expect(isDue(mark(1, "good", null), TODAY)).toBe(true)
  })

  it("waits for the day a check set", () => {
    expect(isDue(mark(1, "good", "2026-12-02"), TODAY)).toBe(true)
    expect(isDue(mark(1, "good", TODAY), TODAY)).toBe(true)
    expect(isDue(mark(1, "solid", "2026-12-10"), TODAY)).toBe(false)
  })
})

describe("dueMarks", () => {
  it("puts the worst graded first, then the longest waiting", () => {
    const marks = [
      mark(1, "good", "2026-11-20"),
      mark(2, "needs-work", "2026-11-01"),
      mark(3, "solid", "2026-11-01"),
    ]
    expect(dueMarks(marks, TODAY, 5).map((item) => item.start.ayah)).toEqual([2, 1, 3])
  })

  it("cuts the list to the day's allowance", () => {
    const marks = [mark(1, "good", null), mark(2, "good", null), mark(3, "good", null)]
    expect(dueMarks(marks, TODAY, 2)).toHaveLength(2)
    expect(dueMarks(marks, TODAY, 0)).toHaveLength(0)
  })

  it("leaves out what is not due yet", () => {
    const marks = [mark(1, "solid", "2026-12-10"), mark(2, "needs-work", TODAY)]
    expect(dueMarks(marks, TODAY, 5).map((item) => item.start.ayah)).toEqual([2])
  })
})

describe("surahReview", () => {
  it("walks the learned runs of one surah in printed order", () => {
    const marks = [mark(3, "solid", null), mark(1, "solid", null), mark(2, "solid", null)]
    expect(surahReview(marks, 1, TODAY).map((item) => item.start.ayah)).toEqual([1, 2, 3])
  })

  it("starts at the first run that is due again", () => {
    const marks = [
      mark(1, "solid", "2026-12-20"),
      mark(2, "good", "2026-11-20"),
      mark(3, "good", null),
    ]
    expect(surahReview(marks, 1, TODAY).map((item) => item.start.ayah)).toEqual([2, 3])
  })

  it("offers nothing when no learned run of the surah is due yet", () => {
    const marks = [mark(1, "solid", "2026-12-20"), mark(2, "solid", "2026-12-20")]
    expect(surahReview(marks, 1, TODAY)).toEqual([])
  })

  it("leaves other surahs and unlearned ones out", () => {
    const other: MemorisationMark = {
      start: { surah: 2, ayah: 1, word: 1 },
      end: { surah: 2, ayah: 1, word: 3 },
      grade: "good",
      stage: 0,
      dueOn: null,
      learnedOn: "2026-11-01",
      checkedOn: null,
      lapses: 0,
    }
    expect(surahReview([other], 1, TODAY)).toEqual([])
    expect(surahReview([mark(1, "solid", null), other], 1, TODAY)).toHaveLength(1)
  })
})

describe("reviewFrom", () => {
  it("keeps only the learned run the selection falls in", () => {
    const marks = [mark(1, "good", null), mark(2, "good", null), mark(3, "good", null)]
    const from = { start: { surah: 1, ayah: 2, word: 1 }, end: { surah: 1, ayah: 2, word: 2 } }
    expect(reviewFrom(marks, from).map((item) => item.start.ayah)).toEqual([2])
  })

  it("keeps a run the selection only points into", () => {
    const marks = [mark(1, "good", null), mark(3, "good", null)]
    const inside = { start: { surah: 1, ayah: 3, word: 2 }, end: { surah: 1, ayah: 3, word: 2 } }
    expect(reviewFrom(marks, inside).map((item) => item.start.ayah)).toEqual([3])
  })
})
