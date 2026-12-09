import { describe, expect, it } from "vitest"
import type { SelectionRun } from "../../src/lib/domain/schemas"
import {
  type Struggle,
  StruggleRepository,
  withinStruggle,
} from "../../src/lib/features/memorisation/data/struggle-repository"

function createStorage(initial: Record<string, string> = {}): Pick<Storage, "getItem" | "setItem"> {
  const items = new Map(Object.entries(initial))
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value)
    },
  }
}

const TODAY = "2026-12-03"

/** The fourth printed word of Al-Baqarah 2:255. */
const WORD: SelectionRun = {
  start: { surah: 2, ayah: 255, word: 4 },
  end: { surah: 2, ayah: 255, word: 4 },
}
/** The third to sixth words of the same ayah. */
const PHRASE: SelectionRun = {
  start: { surah: 2, ayah: 255, word: 3 },
  end: { surah: 2, ayah: 255, word: 6 },
}
/** A word in a later surah, so ordering is visible. */
const LATER: SelectionRun = {
  start: { surah: 3, ayah: 1, word: 1 },
  end: { surah: 3, ayah: 1, word: 1 },
}

const MARK: Struggle = { ...WORD, markedOn: TODAY }

describe("StruggleRepository", () => {
  it("starts empty and keeps a marked word with its day", () => {
    const repository = new StruggleRepository(createStorage())
    expect(repository.list()).toEqual([])
    expect(repository.add(WORD, TODAY)).toEqual([MARK])
    expect(repository.list()).toEqual([MARK])
  })

  it("keeps one record for a run it already holds", () => {
    const repository = new StruggleRepository(createStorage())
    repository.add(WORD, TODAY)
    expect(repository.add(WORD, "2026-12-05")).toEqual([MARK])
  })

  it("lets a phrase adopt the words already marked inside it", () => {
    const repository = new StruggleRepository(createStorage())
    repository.add(WORD, TODAY)
    expect(repository.add(PHRASE, TODAY)).toEqual([{ ...PHRASE, markedOn: TODAY }])
  })

  it("leaves a phrase alone when a word inside it is marked", () => {
    const repository = new StruggleRepository(createStorage())
    const phrase = { ...PHRASE, markedOn: TODAY }
    repository.add(PHRASE, TODAY)
    expect(repository.add(WORD, TODAY)).toEqual([phrase])
  })

  it("drops the struggle that holds a run", () => {
    const repository = new StruggleRepository(createStorage())
    repository.add(PHRASE, TODAY)
    expect(repository.remove(WORD)).toEqual([])
    expect(repository.list()).toEqual([])
  })

  it("keeps the list in mushaf order", () => {
    const repository = new StruggleRepository(createStorage())
    repository.add(LATER, TODAY)
    repository.add(WORD, TODAY)
    expect(repository.list().map((item) => item.start.surah)).toEqual([2, 3])
  })

  it("rejects a reversed run", () => {
    const repository = new StruggleRepository(createStorage())
    expect(() => repository.add({ start: PHRASE.end, end: PHRASE.start }, TODAY)).toThrow()
  })

  it("rejects malformed saved data", () => {
    const repository = new StruggleRepository(createStorage({ "qm.struggles": "not-json" }))
    expect(() => repository.list()).toThrow("Saved struggles are not valid JSON")
  })
})

describe("withinStruggle", () => {
  it("holds a run whose ends sit inside it", () => {
    expect(withinStruggle(PHRASE, WORD)).toBe(true)
    expect(withinStruggle(WORD, PHRASE)).toBe(false)
    expect(withinStruggle(WORD, WORD)).toBe(true)
  })
})
