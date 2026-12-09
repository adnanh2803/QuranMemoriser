import { describe, expect, it } from "vitest"
import type { SelectionRun } from "../../src/lib/domain/schemas"
import {
  type Struggle,
  StruggleRepository,
} from "../../src/lib/features/memorisation/data/struggle-repository"
import { ReaderStruggles } from "../../src/lib/features/memorisation/model/reader-struggles.svelte"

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
/** A fixed clock, so a struggle is always dated the same day. */
const CLOCK = () => new Date(2026, 11, 3)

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

const MARK: Struggle = { ...WORD, markedOn: TODAY }

function model(repository = new StruggleRepository(createStorage())): ReaderStruggles {
  return new ReaderStruggles(repository, CLOCK)
}

describe("ReaderStruggles", () => {
  it("starts empty and loads the saved spots", () => {
    const repository = new StruggleRepository(createStorage())
    repository.add(WORD, TODAY)
    const struggles = model(repository)
    expect(struggles.load()).toBeNull()
    expect(struggles.words).toEqual([MARK])
    expect(struggles.has(WORD)).toBe(true)
    expect(struggles.count).toBe(1)
  })

  it("dates a marked spot with today", () => {
    const struggles = model()
    expect(struggles.add(WORD)).toBeNull()
    expect(struggles.words).toEqual([MARK])
    expect(struggles.today).toBe(TODAY)
    expect(struggles.runs).toEqual([WORD])
  })

  it("reads every spot as a run a sitting can recite", () => {
    const struggles = model()
    struggles.add(PHRASE)
    expect(struggles.runs).toEqual([PHRASE])
  })

  it("drops the struggle that holds the run", () => {
    const struggles = model()
    struggles.add(WORD)
    expect(struggles.remove(WORD)).toBeNull()
    expect(struggles.words).toEqual([])
    expect(struggles.has(WORD)).toBe(false)
  })

  it("returns an error message instead of throwing on corrupt storage", () => {
    const repository = new StruggleRepository(createStorage({ "qm.struggles": "broken" }))
    const struggles = model(repository)
    expect(struggles.load()).toBe("Saved struggles are not valid JSON")
    expect(struggles.words).toEqual([])
    expect(struggles.add(WORD)).toBe("Saved struggles are not valid JSON")
  })
})
