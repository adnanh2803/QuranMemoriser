/**
 * The day's plan: a new portion to learn, and the learned runs due for review
 * split into the recent ones and the old ones.
 *
 * The plan surah is the one the reader says they are memorising. Its next new
 * portion starts at the first verse not yet fully learned and takes as many
 * uncovered verses as the day's allowance has left, so a part-learned surah
 * continues where it stopped instead of starting over.
 *
 * Review is budgeted in printed pages, not in runs: a two-word run and a
 * three-page run do not cost the same. The recent runs (sabqi) and the old ones
 * (manzil) each have their own budget, and a run that does not fit stays due, so
 * it is first in line tomorrow rather than dropped.
 */
import type { AyahMeta, SelectionRun, SurahSummary } from "../../../domain/schemas"
import type { MemorisationMark } from "../data/memorisation-repository"
import type { PlanDay, PlanSettings } from "../data/plan-repository"
import { LADDER_DAYS } from "./ladder"
import {
  ordinalOf,
  verseCovered,
  type WordGrid,
  type WordInterval,
  wordGrid,
  wordUnion,
} from "./memorisation-coverage"
import { daysBetween } from "./plan-dates"
import { dueSorted } from "./review-schedule"

/** Runs learned within this many days are the recent ones, the sabqi. */
export const SABQI_DAYS = 30

/** A verse's printed page, by surah and ayah. */
export type PageOf = (surah: number, ayah: number) => number | null

/** What the Today panel shows, computed from the stores on every open. */
export interface DailyPlan {
  /** The next run to learn, or null when the day's allowance is spent. */
  sabaq: SelectionRun | null
  /** Recent learned runs due today, the worst graded first. */
  sabqi: MemorisationMark[]
  /** Older learned runs due today, the worst graded first. */
  manzil: MemorisationMark[]
  /** The pages each portion may take, and the cycle they imply. */
  pages: { sabqi: number; manzil: number; cycle: number }
  /** Due runs that did not fit today's budget; they are first tomorrow. */
  waiting: number
  /** Ayat learned today, from the log. */
  learnedToday: number
  /** Ranges reviewed today, from the log. */
  reviewedToday: number
  /** The plan surah's verse count; zero when no surah is chosen. */
  surahVerseCount: number
  /** Ayat of the plan surah already fully learned. */
  surahLearned: number
  /** Every verse of the plan surah is learned. */
  surahDone: boolean
}

export interface PlanInput {
  surahs: readonly SurahSummary[]
  /** `verseWordCounts` for the same surahs; empty until the word index loads. */
  wordsPerVerse: readonly number[]
  /** The verse index, for the printed page each run sits on. */
  ayahs: readonly AyahMeta[]
  marks: readonly MemorisationMark[]
  settings: PlanSettings
  log: readonly PlanDay[]
  today: string
}

export const EMPTY_PLAN: DailyPlan = {
  sabaq: null,
  sabqi: [],
  manzil: [],
  pages: { sabqi: 0, manzil: 0, cycle: LADDER_DAYS.length },
  waiting: 0,
  learnedToday: 0,
  reviewedToday: 0,
  surahVerseCount: 0,
  surahLearned: 0,
  surahDone: false,
}

/** Every run the day takes, in the order a sitting reads them. */
export function dueRuns(plan: DailyPlan): MemorisationMark[] {
  return [...plan.sabqi, ...plan.manzil]
}

/** Build the day's plan; an unloaded word index yields the empty plan. */
export function buildDailyPlan(input: PlanInput): DailyPlan {
  const today = input.log.find((day) => day.date === input.today)
  const learnedToday = today?.learned ?? 0
  const reviewedToday = today?.reviewed ?? 0
  const pageOf = pageLookup(input.ayahs)
  const due = dueSorted(input.marks, input.today)

  // The split is by age alone, so a range never sits in both portions. A mark
  // with no learning day is an old one: it cannot be recent.
  const sabqiDue: MemorisationMark[] = []
  const manzilDue: MemorisationMark[] = []
  for (const mark of due) {
    const age =
      mark.learnedOn === null ? Number.POSITIVE_INFINITY : daysBetween(mark.learnedOn, input.today)
    if (age <= SABQI_DAYS) sabqiDue.push(mark)
    else manzilDue.push(mark)
  }
  const sabqi = fitToPages(sabqiDue, input.settings.sabqiPages, pageOf)
  const manzil = fitToPages(manzilDue, input.settings.manzilPages, pageOf)
  const pages = {
    sabqi: input.settings.sabqiPages,
    manzil: input.settings.manzilPages,
    cycle: cycleDays(input.marks, input.settings.manzilPages, pageOf),
  }
  const waiting = due.length - sabqi.length - manzil.length
  const review = { sabqi, manzil, pages, waiting, learnedToday, reviewedToday }

  const surah = input.settings.surah
  if (surah === null || input.wordsPerVerse.length === 0) {
    return { ...EMPTY_PLAN, ...review }
  }
  const summary = input.surahs[surah - 1]
  if (summary === undefined || summary.surah !== surah) {
    return { ...EMPTY_PLAN, ...review }
  }

  const grid = wordGrid(input.surahs, input.wordsPerVerse)
  const union = wordUnion(grid, input.surahs, input.marks)
  const first = grid.verseStart[surah - 1] ?? 0
  const last = first + summary.verseCount - 1
  let surahLearned = 0
  for (let verse = first; verse <= last; verse += 1) {
    if (verseCovered(grid, union, verse)) surahLearned += 1
  }
  const surahDone = surahLearned === summary.verseCount
  const budget = Math.max(0, input.settings.dailyAyat - learnedToday)
  const sabaq =
    surahDone || budget === 0 ? null : portionFrom(grid, union, summary, first, last, budget)
  return {
    ...EMPTY_PLAN,
    ...review,
    sabaq,
    surahVerseCount: summary.verseCount,
    surahLearned,
    surahDone,
  }
}

/** Which printed page each verse is on, for `pagesOf` and `cycleDays`. */
export function pageLookup(ayahs: readonly AyahMeta[]): PageOf {
  const pages = new Map<string, number>()
  for (const ayah of ayahs) pages.set(`${ayah.surah}:${ayah.ayah}`, ayah.page)
  return (surah, ayah) => pages.get(`${surah}:${ayah}`) ?? null
}

/**
 * How many printed pages a run costs: the pages it spans. A run inside one page
 * costs one page however few of its words it covers, and a run whose page cannot
 * be looked up is charged one page rather than nothing.
 */
export function pagesOf(mark: SelectionRun, pageOf: PageOf): number {
  const from = pageOf(mark.start.surah, mark.start.ayah)
  const to = pageOf(mark.end.surah, mark.end.ayah)
  if (from === null || to === null) return 1
  return Math.max(1, Math.abs(to - from) + 1)
}

/**
 * The runs that fit a page budget, in the order given. The first run is taken
 * even when it alone exceeds the budget, so a long range is never starved by a
 * short budget; later ones wait for tomorrow.
 */
function fitToPages(
  marks: readonly MemorisationMark[],
  budget: number,
  pageOf: PageOf,
): MemorisationMark[] {
  const taken: MemorisationMark[] = []
  let spent = 0
  for (const mark of marks) {
    const cost = pagesOf(mark, pageOf)
    if (taken.length > 0 && spent + cost > budget) continue
    taken.push(mark)
    spent += cost
  }
  return taken
}

/**
 * The days a whole revision cycle takes at the manzil budget, never shorter than
 * the ladder: this is the longest a range may wait, so nothing rests for months
 * while the reader only revises a few pages a day.
 */
export function cycleDays(
  marks: readonly MemorisationMark[],
  manzilPages: number,
  pageOf: PageOf,
): number {
  const pages = new Set<number>()
  for (const mark of marks) {
    const from = pageOf(mark.start.surah, mark.start.ayah)
    const to = pageOf(mark.end.surah, mark.end.ayah)
    if (from === null || to === null) continue
    for (let page = Math.min(from, to); page <= Math.max(from, to); page += 1) pages.add(page)
  }
  return Math.max(LADDER_DAYS.length, Math.ceil(pages.size / Math.max(1, manzilPages)))
}

/** The first uncovered verses of the surah, up to `budget` of them. */
function portionFrom(
  grid: WordGrid,
  union: readonly WordInterval[],
  summary: SurahSummary,
  first: number,
  last: number,
  budget: number,
): SelectionRun | null {
  let from = -1
  let to = -1
  for (let verse = first; verse <= last; verse += 1) {
    if (verseCovered(grid, union, verse)) continue
    if (from === -1) from = verse
    to = verse
    if (to - from + 1 >= budget) break
  }
  if (from === -1 || to === -1) return null
  const startAyah = from - first + 1
  const endAyah = to - first + 1
  return {
    start: { surah: summary.surah, ayah: startAyah, word: 1 },
    // The end medallion is the verse's last printed slot, so the proposed run
    // covers the whole verse rather than all but its marker.
    end: { surah: summary.surah, ayah: endAyah, word: wordSlots(grid, to) },
  }
}

/** Printed slots of a verse: its words plus the end medallion. */
function wordSlots(grid: WordGrid, verse: number): number {
  return Math.max(1, grid.wordsPerVerse[verse] ?? 0) + 1
}

/** Where a run starts, for navigation and wording. */
export function firstPageOf(
  ayahs: readonly { surah: number; ayah: number; page: number }[],
  run: SelectionRun,
): number | null {
  return (
    ayahs.find((ayah) => ayah.surah === run.start.surah && ayah.ayah === run.start.ayah)?.page ??
    null
  )
}

/** A run's ordinals, so a caller can tell when two runs overlap. */
export function runOrdinals(
  grid: WordGrid,
  surahs: readonly SurahSummary[],
  run: SelectionRun,
): WordInterval | null {
  const start = ordinalOf(grid, surahs, run.start)
  const end = ordinalOf(grid, surahs, run.end)
  if (start === null || end === null) return null
  return { start: Math.min(start, end), end: Math.max(start, end) }
}
