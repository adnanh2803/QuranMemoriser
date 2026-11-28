import { describe, expect, it } from "vitest"
import type { VerseKey } from "../../src/lib/domain/schemas"
import {
  BookmarkRepository,
  type WordRangeBookmark,
} from "../../src/lib/features/mushaf/data/bookmark-repository"
import { ReaderBookmarks } from "../../src/lib/features/mushaf/model/reader-bookmarks.svelte"

function createStorage(initial: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
  }
}

const RANGE: WordRangeBookmark = {
  start: { surah: 1, ayah: 1, word: 1 },
  end: { surah: 1, ayah: 2, word: 3 },
}

function model(repository = new BookmarkRepository(createStorage())): ReaderBookmarks {
  return new ReaderBookmarks(repository)
}

describe("ReaderBookmarks", () => {
  it("starts empty and derives a count of zero", () => {
    const bookmarks = model()
    expect(bookmarks.saved).toEqual([])
    expect(bookmarks.wordRanges).toEqual([])
    expect(bookmarks.count).toBe(0)
    expect(bookmarks.open).toBe(false)
  })

  it("loads verse and word-range bookmarks from the repository", () => {
    const repository = new BookmarkRepository(createStorage())
    repository.add(["2:255", "1:1"])
    repository.addWordRange(RANGE)

    const bookmarks = model(repository)
    expect(bookmarks.load()).toBeNull()
    expect(bookmarks.saved).toEqual(["2:255", "1:1"])
    expect(bookmarks.wordRanges).toEqual([RANGE])
    expect(bookmarks.count).toBe(3)
  })

  it("returns an error message instead of throwing on corrupt storage", () => {
    const repository = new BookmarkRepository(createStorage({ "qm.bookmarks": "broken" }))
    const bookmarks = model(repository)
    expect(bookmarks.load()).toBe("Saved bookmarks are not valid JSON")
    expect(bookmarks.saved).toEqual([])
  })

  it("removes a verse bookmark and keeps the rest", () => {
    const repository = new BookmarkRepository(createStorage())
    repository.add(["1:1", "2:255"])
    const bookmarks = model(repository)
    bookmarks.load()

    expect(bookmarks.remove("1:1")).toBeNull()
    expect(bookmarks.saved).toEqual(["2:255"])
    expect(bookmarks.count).toBe(1)
  })

  it("removes a word-range bookmark and keeps the rest", () => {
    const repository = new BookmarkRepository(createStorage())
    repository.addWordRange(RANGE)
    const bookmarks = model(repository)
    bookmarks.load()

    expect(bookmarks.removeWordRange(RANGE)).toBeNull()
    expect(bookmarks.wordRanges).toEqual([])
    expect(bookmarks.count).toBe(0)
  })

  it("returns an error message when a remove cannot read storage", () => {
    const repository = new BookmarkRepository(createStorage({ "qm.bookmarks": "broken" }))
    const bookmarks = model(repository)
    expect(bookmarks.remove("2:255" as VerseKey)).toBe("Saved bookmarks are not valid JSON")
  })
})
