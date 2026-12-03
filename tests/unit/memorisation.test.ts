import { describe, expect, it } from "vitest"
import { BookmarkRepository } from "../../src/lib/features/mushaf/data/bookmark-repository"
import {
  type MemorisationMark,
  MemorisationRepository,
  memorisationMarkKey,
} from "../../src/lib/features/mushaf/data/memorisation-repository"

function createStorage(initial: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
  }
}

const RANGE: MemorisationMark = {
  start: { surah: 1, ayah: 1, word: 1 },
  end: { surah: 1, ayah: 1, word: 5 },
}

describe("MemorisationRepository", () => {
  it("starts empty", () => {
    expect(new MemorisationRepository(createStorage()).list()).toEqual([])
  })

  it("adds a mark once and removes it", () => {
    const repository = new MemorisationRepository(createStorage())
    expect(repository.add(RANGE)).toEqual([RANGE])
    expect(repository.add(RANGE)).toEqual([RANGE])
    expect(repository.list()).toEqual([RANGE])
    expect(repository.remove(RANGE)).toEqual([])
    expect(repository.list()).toEqual([])
  })

  it("keeps learned marks apart from bookmarks", () => {
    const storage = createStorage()
    const memorisation = new MemorisationRepository(storage)
    const bookmarks = new BookmarkRepository(storage)
    memorisation.add(RANGE)
    bookmarks.addWordRange(RANGE)
    expect(memorisation.list()).toEqual([RANGE])
    bookmarks.removeWordRange(RANGE)
    expect(memorisation.list()).toEqual([RANGE])
  })

  it("clears every mark", () => {
    const repository = new MemorisationRepository(createStorage())
    repository.add(RANGE)
    repository.add({ start: { surah: 2, ayah: 1, word: 1 }, end: { surah: 2, ayah: 2, word: 3 } })
    expect(repository.clear()).toEqual([])
    expect(repository.list()).toEqual([])
  })

  it("rejects a reversed mark", () => {
    const repository = new MemorisationRepository(createStorage())
    expect(() => repository.add({ start: RANGE.end, end: RANGE.start })).toThrow()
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
    expect(memorisationMarkKey(RANGE)).toBe("1:1:1-1:1:5")
  })
})
