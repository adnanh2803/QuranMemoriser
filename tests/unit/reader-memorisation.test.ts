import { describe, expect, it } from "vitest"
import type { SelectionRun, SurahSummary } from "../../src/lib/domain/schemas"
import {
  type MemorisationMark,
  MemorisationRepository,
} from "../../src/lib/features/memorisation/data/memorisation-repository"
import type { WordLedger } from "../../src/lib/features/mushaf/data/word-ledger"
import { ReaderMemorisation } from "../../src/lib/features/memorisation/model/reader-memorisation.svelte"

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
/** A fixed clock, so a mark is always dated the same day. */
const CLOCK = () => new Date(2026, 11, 3)

const SURAHS: SurahSummary[] = [
  {
    surah: 1,
    name: "Al-Fatihah",
    arabicName: "الفاتحة",
    transliteration: "Al-Fatihah",
    englishName: "The Opening",
    revelation: "makkah",
    revelationOrder: 5,
    verseCount: 1,
    bismillahPre: true,
    firstPage: 1,
    lastPage: 1,
  },
]

const LEDGER: WordLedger = {
  wordIndex: () => undefined,
  verseWordCount: (key) => (key === "1:1" ? 5 : undefined),
}

function model(repository = new MemorisationRepository(createStorage())): ReaderMemorisation {
  return new ReaderMemorisation(repository, CLOCK)
}

describe("ReaderMemorisation", () => {
  it("starts empty and reports no coverage before the word index loads", () => {
    const memorisation = model()
    expect(memorisation.marks).toEqual([])
    expect(memorisation.report(SURAHS, null)).toBeNull()
  })

  it("loads the saved marks", () => {
    const repository = new MemorisationRepository(createStorage())
    repository.add(RUN, TODAY)
    const memorisation = model(repository)
    expect(memorisation.load()).toBeNull()
    expect(memorisation.marks).toEqual([MARK])
    expect(memorisation.has(RUN)).toBe(true)
  })

  it("marks a run and derives its coverage", () => {
    const memorisation = model()
    expect(memorisation.add(RUN)).toBeNull()
    expect(memorisation.marks).toEqual([MARK])
    expect(memorisation.today).toBe(TODAY)
    const report = memorisation.report(SURAHS, LEDGER)
    expect(report?.overall.ratio).toBe(1)
  })

  it("records a review on the run", () => {
    const memorisation = model()
    memorisation.add(RUN)
    expect(memorisation.review(RUN, "solid")).toBeNull()
    expect(memorisation.marks[0]?.status).toBe("solid")
    expect(memorisation.marks[0]?.reviewedOn).toBe(TODAY)
  })

  it("removes a mark it already has", () => {
    const memorisation = model()
    memorisation.add(RUN)
    expect(memorisation.remove(RUN)).toBeNull()
    expect(memorisation.marks).toEqual([])
    expect(memorisation.has(RUN)).toBe(false)
  })

  it("returns an error message instead of throwing on corrupt storage", () => {
    const repository = new MemorisationRepository(createStorage({ "qm.memorisation": "broken" }))
    const memorisation = model(repository)
    expect(memorisation.load()).toBe("Saved memorisation marks are not valid JSON")
    expect(memorisation.marks).toEqual([])
    expect(memorisation.add(RUN)).toBe("Saved memorisation marks are not valid JSON")
  })

  it("hides the painted marks without dropping them", () => {
    const memorisation = model()
    memorisation.add(RUN)
    expect(memorisation.show).toBe(true)
    expect(memorisation.visibleMarks).toEqual([MARK])

    memorisation.setShow(false)
    expect(memorisation.visibleMarks).toEqual([])
    expect(memorisation.marks).toEqual([MARK])
    expect(memorisation.has(RUN)).toBe(true)
    expect(memorisation.report(SURAHS, LEDGER)?.overall.ratio).toBe(1)
  })

  it("keeps the hidden state for the next reader", () => {
    model().setShow(false)
    expect(model().show).toBe(false)
  })

  it("starts hidden when the saved preference says so", () => {
    const storage = createStorage({ "qm.showMemorisation": "false" })
    const memorisation = new ReaderMemorisation(new MemorisationRepository(storage), CLOCK)
    memorisation.add(RUN)
    expect(memorisation.visibleMarks).toEqual([])
  })
})
