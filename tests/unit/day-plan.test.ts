import { describe, expect, it } from "vitest"
import type { AyahMeta, SelectionRun, SurahSummary } from "../../src/lib/domain/schemas"
import type { MemorisationMark } from "../../src/lib/features/memorisation/data/memorisation-repository"
import type { PlanSettings } from "../../src/lib/features/memorisation/data/plan-repository"
import {
  buildDailyPlan,
  cycleDays,
  dueRuns,
  pageLookup,
  pagesOf,
  SABQI_DAYS,
} from "../../src/lib/features/memorisation/model/day-plan"

const TODAY = "2026-12-03"

function surah(number: number, verseCount: number): SurahSummary {
  return {
    surah: number,
    name: `Surah ${number}`,
    arabicName: "سورة",
    transliteration: "Surah",
    englishName: "Surah",
    revelation: "makkah",
    revelationOrder: number,
    verseCount,
    bismillahPre: true,
    firstPage: 1,
    lastPage: 604,
  }
}

/** One verse of Surah 1, on a chosen printed page. */
function ayah(number: number, page: number): AyahMeta {
  return {
    surah: 1,
    ayah: number,
    page,
    juz: 1,
    hizb: 1,
    rubElHizb: 1,
    ruku: 1,
    manzil: 1,
    sajdah: null,
    text: "",
  }
}

/** Four verses: 1:1–1:2 on page 1, 1:3–1:4 on page 2. */
const AYAHS: AyahMeta[] = [ayah(1, 1), ayah(2, 1), ayah(3, 2), ayah(4, 2)]
const SURAHS: SurahSummary[] = [surah(1, 4)]
/** Three printed words in each verse. */
const WORDS = [3, 3, 3, 3]

const SETTINGS: PlanSettings = {
  surah: 1,
  dailyAyat: 2,
  repeats: 3,
  sabqiPages: 2,
  manzilPages: 2,
}

function run(ayahFrom: number, ayahTo = ayahFrom): SelectionRun {
  return {
    start: { surah: 1, ayah: ayahFrom, word: 1 },
    end: { surah: 1, ayah: ayahTo, word: 4 },
  }
}

function mark(
  ayahFrom: number,
  ayahTo: number,
  learnedOn: string,
  grade: MemorisationMark["grade"] = "good",
): MemorisationMark {
  return {
    ...run(ayahFrom, ayahTo),
    grade,
    stage: 0,
    dueOn: TODAY,
    learnedOn,
    checkedOn: null,
    lapses: 0,
  }
}

function plan(marks: MemorisationMark[], settings: PlanSettings = SETTINGS) {
  return buildDailyPlan({
    surahs: SURAHS,
    wordsPerVerse: WORDS,
    ayahs: AYAHS,
    marks,
    settings,
    log: [],
    today: TODAY,
  })
}

describe("pagesOf", () => {
  it("charges the pages a run spans, and one for a run inside a page", () => {
    const pageOf = pageLookup(AYAHS)
    expect(pagesOf(run(1), pageOf)).toBe(1)
    expect(pagesOf(run(1, 2), pageOf)).toBe(1)
    expect(pagesOf(run(1, 3), pageOf)).toBe(2)
    expect(pagesOf(run(1, 4), pageOf)).toBe(2)
  })

  it("charges one page when the verse cannot be looked up", () => {
    expect(pagesOf(run(1, 4), () => null)).toBe(1)
  })
})

describe("buildDailyPlan", () => {
  it("splits the due runs by age, recent before older", () => {
    const recent = mark(1, 2, "2026-11-20")
    const older = mark(3, 4, "2026-09-01")
    const result = plan([recent, older])
    expect(result.sabqi.map((item) => item.start.ayah)).toEqual([1])
    expect(result.manzil.map((item) => item.start.ayah)).toEqual([3])
    expect(dueRuns(result)).toEqual([recent, older])
  })

  it("puts a run learned on the edge of the window in the recent portion", () => {
    const edge = mark(1, 2, "2026-11-03")
    expect(plan([edge]).sabqi).toHaveLength(1)
    const past = mark(3, 4, "2026-11-02")
    expect(plan([past]).manzil).toHaveLength(1)
    expect(SABQI_DAYS).toBe(30)
  })

  it("takes what fits the page budget and says what waits", () => {
    // Two two-page runs and a budget of two pages: one fits, two wait.
    const marks = [
      mark(1, 4, "2026-11-20"),
      mark(1, 4, "2026-11-21"),
      mark(1, 4, "2026-11-22"),
    ]
    const result = plan(marks)
    expect(result.sabqi).toHaveLength(1)
    expect(result.waiting).toBe(2)
  })

  it("never starves a range longer than the budget", () => {
    const long = mark(1, 4, "2026-11-20")
    const result = plan([long], { ...SETTINGS, sabqiPages: 1 })
    expect(result.sabqi).toEqual([long])
  })

  it("takes the worst graded first within a portion", () => {
    const weak = mark(1, 2, "2026-11-20", "needs-work")
    const strong = mark(3, 4, "2026-11-20", "solid")
    const result = plan([strong, weak])
    expect(result.sabqi.map((item) => item.grade)).toEqual(["needs-work", "solid"])
  })

  it("proposes the next uncovered ayat, up to the day's allowance", () => {
    const result = plan([mark(1, 2, "2026-11-20")])
    expect(result.sabaq?.start).toEqual({ surah: 1, ayah: 3, word: 1 })
    expect(result.sabaq?.end).toEqual({ surah: 1, ayah: 4, word: 4 })
    expect(result.surahLearned).toBe(2)
    expect(result.surahDone).toBe(false)
  })

  it("proposes nothing once the surah is learned", () => {
    const result = plan([mark(1, 4, "2026-11-20")])
    expect(result.sabaq).toBeNull()
    expect(result.surahDone).toBe(true)
  })

  it("keeps the review portions before the word index has loaded", () => {
    const result = buildDailyPlan({
      surahs: [],
      wordsPerVerse: [],
      ayahs: AYAHS,
      marks: [mark(1, 2, "2026-11-20")],
      settings: SETTINGS,
      log: [],
      today: TODAY,
    })
    expect(result.sabaq).toBeNull()
    expect(result.sabqi).toHaveLength(1)
  })
})

describe("cycleDays", () => {
  it("counts the days the whole set takes at the older-review budget", () => {
    const pageOf = pageLookup(AYAHS)
    expect(cycleDays([mark(1, 4, "2026-11-20")], 1, pageOf)).toBe(6)
    expect(cycleDays([mark(1, 4, "2026-11-20")], 2, pageOf)).toBe(6)
  })

  it("never goes below the ladder's own length", () => {
    const pageOf = pageLookup(AYAHS)
    expect(cycleDays([mark(1, 2, "2026-11-20")], 100, pageOf)).toBe(6)
  })
})
