import { describe, expect, it } from "vitest"
import type { SelectionRun } from "../../src/lib/domain/schemas"
import { BookmarkRepository } from "../../src/lib/features/mushaf/data/bookmark-repository"
import {
  type MemorisationMark,
  MemorisationRepository,
  memorisationMarkKey,
} from "../../src/lib/features/memorisation/data/memorisation-repository"

function createStorage(initial: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
  }
}

const RUN: SelectionRun = {
  start: { surah: 1, ayah: 1, word: 1 },
  end: { surah: 1, ayah: 1, word: 5 },
}
const TODAY = "2026-12-03"
/** Where a freshly learned run sits: the first rung, due the next day. */
const AT = { stage: 0, dueOn: "2026-12-04" }
const MARK: MemorisationMark = {
  ...RUN,
  grade: "good",
  stage: 0,
  dueOn: "2026-12-04",
  learnedOn: TODAY,
  checkedOn: null,
  lapses: 0,
}
const OTHER: SelectionRun = {
  start: { surah: 2, ayah: 1, word: 1 },
  end: { surah: 2, ayah: 2, word: 3 },
}

describe("MemorisationRepository", () => {
  it("starts empty", () => {
    expect(new MemorisationRepository(createStorage()).list()).toEqual([])
  })

  it("adds a mark once, dated for today, and removes it", () => {
    const repository = new MemorisationRepository(createStorage())
    expect(repository.add(RUN, AT, TODAY)).toEqual([MARK])
    expect(repository.add(RUN, AT, TODAY)).toEqual([MARK])
    expect(repository.list()).toEqual([MARK])
    expect(repository.remove(RUN)).toEqual([])
    expect(repository.list()).toEqual([])
  })

  it("keeps learned marks apart from bookmarks", () => {
    const storage = createStorage()
    const memorisation = new MemorisationRepository(storage)
    const bookmarks = new BookmarkRepository(storage)
    memorisation.add(RUN, AT, TODAY)
    bookmarks.addWordRange(RUN)
    expect(memorisation.list()).toEqual([MARK])
    bookmarks.removeWordRange(RUN)
    expect(memorisation.list()).toEqual([MARK])
  })

  it("clears every mark", () => {
    const repository = new MemorisationRepository(createStorage())
    repository.add(RUN, AT, TODAY)
    repository.add(OTHER, AT, TODAY)
    expect(repository.clear()).toEqual([])
    expect(repository.list()).toEqual([])
  })

  it("records a check without moving the mark", () => {
    const repository = new MemorisationRepository(createStorage())
    repository.add(RUN, AT, TODAY)
    const checked = repository.check(
      RUN,
      { grade: "solid", stage: 2, dueOn: "2026-12-17", lapse: false },
      "2026-12-10",
    )
    expect(checked).toEqual([
      { ...MARK, grade: "solid", stage: 2, dueOn: "2026-12-17", checkedOn: "2026-12-10" },
    ])
    expect(repository.list()[0]?.learnedOn).toBe(TODAY)
  })

  it("counts a restart as a lapse", () => {
    const repository = new MemorisationRepository(createStorage())
    repository.add(RUN, AT, TODAY)
    repository.check(
      RUN,
      { grade: "needs-work", stage: 0, dueOn: "2026-12-11", lapse: true },
      "2026-12-10",
    )
    const mark = repository.list()[0]
    expect(mark?.grade).toBe("needs-work")
    expect(mark?.stage).toBe(0)
    expect(mark?.lapses).toBe(1)
  })

  it("leaves other marks alone when one is checked", () => {
    const repository = new MemorisationRepository(createStorage())
    repository.add(RUN, AT, TODAY)
    repository.add(OTHER, AT, TODAY)
    const marks = repository.check(
      RUN,
      { grade: "solid", stage: 2, dueOn: "2026-12-17", lapse: false },
      "2026-12-10",
    )
    expect(marks).toHaveLength(2)
    expect(marks.find((mark) => mark.start.surah === 2)?.grade).toBe("good")
  })

  it("restarts a range saved still learning before the ladder", () => {
    const repository = new MemorisationRepository(
      createStorage({
        "qm.memorisation": JSON.stringify([
          { ...RUN, status: "learning", reviewedOn: "2026-12-01" },
        ]),
      }),
    )
    expect(repository.list()).toEqual([
      { ...MARK, grade: "needs-work", dueOn: null, learnedOn: null, checkedOn: "2026-12-01" },
    ])
  })

  it("stands a range saved solid on the second rung", () => {
    const repository = new MemorisationRepository(
      createStorage({ "qm.memorisation": JSON.stringify([{ ...RUN, status: "solid" }]) }),
    )
    expect(repository.list()).toEqual([{ ...MARK, stage: 2, dueOn: null, learnedOn: null }])
  })

  it("rejects a reversed mark", () => {
    const repository = new MemorisationRepository(createStorage())
    expect(() => repository.add({ start: RUN.end, end: RUN.start }, AT, TODAY)).toThrow()
  })

  it("rejects malformed saved marks", () => {
    const repository = new MemorisationRepository(createStorage({ "qm.memorisation": "not-json" }))
    expect(() => repository.list()).toThrow("Saved memorisation marks are not valid JSON")
  })

  it("rejects saved slots outside the Quran", () => {
    const repository = new MemorisationRepository(
      createStorage({
        "qm.memorisation":
          '[{"start":{"surah":1,"ayah":1,"word":1},"end":{"surah":999,"ayah":1,"word":1}}]',
      }),
    )
    expect(() => repository.list()).toThrow()
  })

  it("keys a run by its slots", () => {
    expect(memorisationMarkKey(RUN)).toBe("1:1:1-1:1:5")
  })
})
