import { describe, expect, it } from "vitest"
import type { SelectionRun } from "../../src/lib/domain/schemas"
import type {
  MarkGrade,
  MemorisationMark,
} from "../../src/lib/features/memorisation/data/memorisation-repository"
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

/** A sitting whose hooks only record what the bar asked for. */
function model(): { practice: ReaderPractice; graded: MarkGrade[] } {
  const graded: MarkGrade[] = []
  const practice = new ReaderPractice({
    onFocus: () => {},
    onLeave: () => {},
    onGrade: (_mark, grade) => {
      graded.push(grade)
    },
    onLearn: () => {},
    onEnd: () => {},
  })
  return { practice, graded }
}

describe("ReaderPractice", () => {
  it("looks at the range first, blurred and counted", () => {
    const { practice } = model()
    practice.start([MARK, MARK], 3)
    expect(practice.stage).toBe("blur")
    expect(practice.veiled).toBeNull()
    expect(practice.target).toBe(3)
    expect(practice.repeats).toBe(0)
    expect(practice.position).toBe(1)
    expect(practice.size).toBe(2)
  })

  it("counts recitations and hides the range at the target", () => {
    const { practice } = model()
    practice.start([MARK], 2)
    practice.beginRepeat()
    expect(practice.stage).toBe("repeat")

    practice.reciteOnce()
    expect(practice.repeats).toBe(1)
    expect(practice.veiled).toBeNull()

    practice.reciteOnce()
    expect(practice.stage).toBe("record")
    expect(practice.veiled).toEqual(MARK)
  })

  it("steps back from recording to repeating", () => {
    const { practice } = model()
    practice.start([MARK], 1)
    practice.beginRepeat()
    practice.reciteOnce()
    expect(practice.stage).toBe("record")

    practice.back()
    expect(practice.stage).toBe("repeat")
    expect(practice.repeats).toBe(0)
    expect(practice.veiled).toBeNull()
  })

  it("steps back from comparing to recording", () => {
    const { practice } = model()
    practice.start([MARK], 1)
    practice.beginRepeat()
    practice.reciteOnce()
    practice.toCompare()
    expect(practice.veiled).toBeNull()

    practice.back()
    expect(practice.stage).toBe("record")
    expect(practice.veiled).toEqual(MARK)
  })

  it("grades only once the range is compared", () => {
    const { practice, graded } = model()
    practice.start([MARK], 1)
    practice.grade("solid")
    expect(graded).toEqual([])
    expect(practice.summary).toBeNull()

    practice.beginRepeat()
    practice.reciteOnce()
    practice.toRecord()
    practice.toCompare()
    practice.grade("solid")
    expect(graded).toEqual(["solid"])
    expect(practice.summary?.checked.solid).toBe(1)
    expect(practice.active).toBe(false)
  })

  it("moves to the next range blurred, and leaves the last one", () => {
    const { practice } = model()
    practice.start([MARK, MARK], 1)
    practice.beginRepeat()
    practice.reciteOnce()
    practice.toCompare()
    practice.grade("good")
    expect(practice.position).toBe(2)
    expect(practice.stage).toBe("blur")
    expect(practice.repeats).toBe(0)
  })

  it("keeps the range shown in a learning sitting", () => {
    const { practice } = model()
    practice.startLearn(RUN, 3)
    expect(practice.mode).toBe("learn")
    expect(practice.veiled).toBeNull()
  })

  it("turns the reciter on only while it is looking", () => {
    const { practice } = model()
    practice.start([MARK], 1)
    practice.beginRepeat()
    practice.setRecite(true)
    expect(practice.recite).toBe(true)
    expect(model().practice.recite).toBe(true)
  })
})
