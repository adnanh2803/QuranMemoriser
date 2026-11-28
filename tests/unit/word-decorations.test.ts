import { describe, expect, it } from "vitest"
import type { WordRangeBookmark } from "../../src/lib/features/mushaf/data/bookmark-repository"
import type { WordRef } from "../../src/lib/features/mushaf/model/selection.svelte"
import {
  endsRun,
  isAyahEnd,
  isPendingRef,
  refInRanges,
  refInVerse,
  startsRun,
  strokeContinuedAfter,
  strokeContinuedBefore,
} from "../../src/lib/features/mushaf/model/word-decorations"

const ref = (surah: number, ayah: number, word: number): WordRef => ({ surah, ayah, word })
const range: WordRangeBookmark = { start: ref(1, 1, 1), end: ref(1, 2, 3) }

describe("word decorations", () => {
  it("marks the verse-end medallion", () => {
    expect(isAyahEnd(true)).toBe(true)
    expect(isAyahEnd(undefined)).toBe(false)
  })

  it("finds slots inside saved ranges and verses", () => {
    expect(refInRanges(ref(1, 2, 3), [range])).toBe(true)
    expect(refInRanges(ref(1, 2, 4), [range])).toBe(false)
    expect(refInRanges(null, [range])).toBe(false)
    expect(refInVerse(ref(2, 255, 4), "2:255")).toBe(true)
    expect(refInVerse(ref(2, 254, 4), "2:255")).toBe(false)
  })

  it("matches the pending tap by all three coordinates", () => {
    expect(isPendingRef(ref(1, 1, 2), ref(1, 1, 2))).toBe(true)
    expect(isPendingRef(ref(1, 1, 2), ref(1, 1, 3))).toBe(false)
    expect(isPendingRef(null, ref(1, 1, 2))).toBe(false)
  })

  it("finds the edges of consecutive marked words", () => {
    const marked = [true, true, false, true]
    expect([0, 1, 2, 3].map((at) => startsRun(marked, at, (value) => value))).toEqual([
      true,
      false,
      false,
      true,
    ])
    expect([0, 1, 2, 3].map((at) => endsRun(marked, at, (value) => value))).toEqual([
      false,
      true,
      false,
      true,
    ])
  })

  it("detects a stroke that continues across pages", () => {
    const run = { start: ref(1, 1, 1), end: ref(2, 1, 1) }
    expect(strokeContinuedBefore(ref(1, 1, 1), run)).toBe(false)
    expect(strokeContinuedBefore(ref(1, 1, 2), run)).toBe(true)
    expect(strokeContinuedAfter(ref(2, 1, 1), run)).toBe(false)
    expect(strokeContinuedAfter(ref(1, 2, 5), run)).toBe(true)
  })
})
