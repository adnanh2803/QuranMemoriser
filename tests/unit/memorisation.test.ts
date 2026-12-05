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
const MARK: MemorisationMark = { ...RUN, status: "learning", learnedOn: TODAY, reviewedOn: null }

describe("MemorisationRepository", () => {
  it("starts empty", () => {
    expect(new MemorisationRepository(createStorage()).list()).toEqual([])
  })

  it("adds a mark once, dated for today, and removes it", () => {
    const repository = new MemorisationRepository(createStorage())
    expect(repository.add(RUN, TODAY)).toEqual([MARK])
    expect(repository.add(RUN, TODAY)).toEqual([MARK])
    expect(repository.list()).toEqual([MARK])
    expect(repository.remove(RUN)).toEqual([])
    expect(repository.list()).toEqual([])
  })

  it("keeps learned marks apart from bookmarks", () => {
    const storage = createStorage()
    const memorisation = new MemorisationRepository(storage)
    const bookmarks = new BookmarkRepository(storage)
    memorisation.add(RUN, TODAY)
    bookmarks.addWordRange(RUN)
    expect(memorisation.list()).toEqual([MARK])
    bookmarks.removeWordRange(RUN)
    expect(memorisation.list()).toEqual([MARK])
  })

  it("clears every mark", () => {
    const repository = new MemorisationRepository(createStorage())
    const other: SelectionRun = {
      start: { surah: 2, ayah: 1, word: 1 },
      end: { surah: 2, ayah: 2, word: 3 },
    }
    repository.add(RUN, TODAY)
    repository.add(other, TODAY)
    expect(repository.clear()).toEqual([])
    expect(repository.list()).toEqual([])
  })

  it("records a review without moving the mark", () => {
    const repository = new MemorisationRepository(createStorage())
    repository.add(RUN, TODAY)
    const reviewed = repository.review(RUN, "solid", "2026-12-10")
    expect(reviewed).toEqual([{ ...MARK, status: "solid", reviewedOn: "2026-12-10" }])
    expect(repository.list()[0]?.learnedOn).toBe(TODAY)
  })

  it("leaves other marks alone when one is reviewed", () => {
    const repository = new MemorisationRepository(createStorage())
    const other: SelectionRun = {
      start: { surah: 2, ayah: 1, word: 1 },
      end: { surah: 2, ayah: 1, word: 2 },
    }
    repository.add(RUN, TODAY)
    repository.add(other, TODAY)
    const marks = repository.review(RUN, "solid", "2026-12-10")
    expect(marks).toHaveLength(2)
    expect(marks.find((mark) => mark.start.surah === 2)?.status).toBe("learning")
  })

  it("treats marks saved before the schedule existed as solid and due", () => {
    const repository = new MemorisationRepository(
      createStorage({ "qm.memorisation": JSON.stringify([RUN]) }),
    )
    expect(repository.list()).toEqual([
      { ...RUN, status: "solid", learnedOn: null, reviewedOn: null },
    ])
  })

  it("rejects a reversed mark", () => {
    const repository = new MemorisationRepository(createStorage())
    expect(() => repository.add({ start: RUN.end, end: RUN.start }, TODAY)).toThrow()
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
