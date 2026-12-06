/**
 * The day's plan: what to learn next and what is due for review.
 *
 * The plan surah is the one the reader says they are memorising. Its next new
 * portion starts at the first verse not yet fully learned and takes as many
 * uncovered verses as the day's allowance has left, so a part-learned surah
 * continues where it stopped instead of starting over.
 */
import type { SelectionRun, SurahSummary } from "../../../domain/schemas"
import type { MemorisationMark } from "../data/memorisation-repository"
import type { PlanDay, PlanSettings } from "../data/plan-repository"
import {
  ordinalOf,
  verseCovered,
  wordGrid,
  wordUnion,
  type WordGrid,
  type WordInterval,
} from "./memorisation-coverage"
import { dueMarks } from "./review-schedule"

/** What the Today panel shows, computed from the stores on every open. */
export interface DailyPlan {
  /** Learned runs due today, the worst graded first. */
  due: MemorisationMark[]
  /** The next run to learn, or null when the day's allowance is spent. */
  portion: SelectionRun | null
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
  marks: readonly MemorisationMark[]
  settings: PlanSettings
  log: readonly PlanDay[]
  today: string
}

export const EMPTY_PLAN: DailyPlan = {
  due: [],
  portion: null,
  learnedToday: 0,
  reviewedToday: 0,
  surahVerseCount: 0,
  surahLearned: 0,
  surahDone: false,
}

/** Build the day's plan; an unloaded word index yields the empty plan. */
export function buildDailyPlan(input: PlanInput): DailyPlan {
  const today = input.log.find((day) => day.date === input.today)
  const learnedToday = today?.learned ?? 0
  const reviewedToday = today?.reviewed ?? 0
  const due = dueMarks(input.marks, input.today, input.settings.reviewCap)

  const surah = input.settings.surah
  if (surah === null || input.wordsPerVerse.length === 0) {
    return { ...EMPTY_PLAN, due, learnedToday, reviewedToday }
  }
  const summary = input.surahs[surah - 1]
  if (summary === undefined || summary.surah !== surah) {
    return { ...EMPTY_PLAN, due, learnedToday, reviewedToday }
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
  const portion =
    surahDone || budget === 0
      ? null
      : portionFrom(grid, union, summary, first, last, budget)
  return {
    due,
    portion,
    learnedToday,
    reviewedToday,
    surahVerseCount: summary.verseCount,
    surahLearned,
    surahDone,
  }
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
