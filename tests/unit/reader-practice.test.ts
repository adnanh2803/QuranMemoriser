import { describe, expect, it } from "vitest"
import type { SelectionRun } from "../../src/lib/domain/schemas"
import type { MemorisationMark } from "../../src/lib/features/memorisation/data/memorisation-repository"
import { ReaderPractice } from "../../src/lib/features/memorisation/model/reader-practice.svelte"

const RUN: SelectionRun = {
  start: { surah: 1, ayah: 1, word: 1 },
  end: { surah: 1, ayah: 1, word: 5 },
}
const MARK: MemorisationMark = {
  ...RUN,
  grade: "good",
  stage: 0,
  dueOn: null,
  learnedOn: null,
  checkedOn: null,
  lapses: 0,
}

function model(): ReaderPractice {
  return new ReaderPractice({
    onFocus: () => {},
    onGrade: () => {},
    onLearn: () => {},
    onEnd: () => {},
  })
}

describe("ReaderPractice", () => {
  it("steps back from the check to reciting, keeping the range", () => {
    const practice = model()
    practice.start([MARK, MARK])
    practice.reveal()
    expect(practice.veiled).toBeNull()

    practice.back()
    expect(practice.revealed).toBe(false)
    expect(practice.veiled).toEqual(MARK)
    // The range is the same one: the take and the position are kept.
    expect(practice.position).toBe(1)
    expect(practice.size).toBe(2)
  })

  it("steps back from reciting to listening when it listens first", () => {
    const practice = model()
    practice.start([MARK])
    practice.setRecite(true)
    practice.markListened()
    expect(practice.listened).toBe(true)

    practice.back()
    expect(practice.listened).toBe(false)
    expect(practice.revealed).toBe(false)
  })

  it("does not step back before the range is revealed", () => {
    const practice = model()
    practice.start([MARK])
    practice.back()
    expect(practice.revealed).toBe(false)
    expect(practice.position).toBe(1)
  })

  it("remembers blurring the rest of the page", () => {
    const practice = model()
    expect(practice.blur).toBe(false)
    practice.setBlur(true)
    expect(practice.blur).toBe(true)
    expect(model().blur).toBe(true)
  })

  it("has nowhere to step back to once the sitting ended", () => {
    const practice = model()
    practice.start([MARK])
    practice.reveal()
    practice.end()
    practice.back()
    expect(practice.active).toBe(false)
    expect(practice.summary).toBeNull()
  })
})
