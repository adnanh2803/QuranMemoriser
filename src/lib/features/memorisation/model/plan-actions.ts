/**
 * The plan's commands: start a review sitting, show the proposed portion, learn
 * it. They join three stores — the plan, the learned marks and the day's log —
 * so they belong here rather than in the component that renders the button.
 */
import type { AyahMeta, SelectionRun, SurahSummary } from "../../../domain/schemas"
import type { CommandContext } from "../../mushaf/data/mushaf-repository"
import { type DailyPlan, firstPageOf } from "./plan-portion"
import { runVerseCount } from "../../mushaf/model/reader-helpers"
import type { ReaderMemorisation } from "./reader-memorisation.svelte"
import type { ReaderPlan } from "./reader-plan.svelte"
import type { ReaderPractice } from "./reader-practice.svelte"
import { reviewFrom, surahReview } from "./review-schedule"
import { dispatchSelection, SelectRun, type SelectionEngine } from "../../mushaf/model/selection.svelte"

export interface PlanActionDeps {
  plan: ReaderPlan
  memorisation: ReaderMemorisation
  practice: ReaderPractice
  /** The day's plan as the reader sees it. */
  dailyPlan: () => DailyPlan
  surahs: () => readonly SurahSummary[]
  ayahs: () => readonly AyahMeta[]
  selection: SelectionEngine
  context: Promise<CommandContext>
  showPage: (page: number) => void
  /** The panel hands the reader back to the page. */
  closePlan: () => void
  onError: (message: string) => void
}

export interface PlanActions {
  startReview: () => void
  openPortion: () => void
  learnPortion: () => void
  /** A run marked learned from the selection dock counts for the day too. */
  noteLearned: (run: SelectionRun) => void
  /**
   * Revise one surah's learned runs, from the first one due, with the recitation
   * beside the reader's own voice; a surah with none says how to mark one.
   */
  practiseSurah: (surah: number) => void
  /** Revise the learned runs from the reader's selection onward. */
  practiseSelection: () => void
  /** Choose the plan's surah, or its daily ayat; a bad value is reported. */
  chooseSurah: (surah: number | null) => void
  setDailyAyat: (ayat: number) => void
}

export function createPlanActions(deps: PlanActionDeps): PlanActions {
  /** Learn the proposed portion in one tap, and count it for the day. */
  function learnPortion(): void {
    const run = deps.dailyPlan().portion
    if (run === null) return
    const error = deps.memorisation.add(run)
    if (error) {
      deps.onError(error)
      return
    }
    noteLearned(run)
  }

  function noteLearned(run: SelectionRun): void {
    const error = deps.plan.noteLearned(runVerseCount(deps.surahs(), run))
    if (error) deps.onError(error)
  }

  function practiseSurah(surah: number): void {
    const marks = surahReview(deps.memorisation.marks, surah, deps.plan.today)
    deps.closePlan()
    if (marks.length === 0) {
      const first = deps.ayahs().find((ayah) => ayah.surah === surah)
      if (first) deps.showPage(first.page)
      deps.onError("Nothing is learned in this surah yet — select a range, then tap Learned")
      return
    }
    deps.practice.start(marks)
  }

  function practiseSelection(): void {
    const run = deps.selection.run
    if (run === null) return
    const marks = reviewFrom(deps.memorisation.marks, run)
    if (marks.length === 0) {
      deps.onError("No learned ranges from here yet")
      return
    }
    deps.practice.start(marks)
  }

  function chooseSurah(surah: number | null): void {
    const error = deps.plan.setSurah(surah)
    if (error) deps.onError(error)
  }

  function setDailyAyat(ayat: number): void {
    const error = deps.plan.setDailyAyat(ayat)
    if (error) deps.onError(error)
  }

  return {
    startReview() {
      deps.closePlan()
      deps.practice.start(deps.dailyPlan().due)
    },

    /** Show the proposed portion with the normal selection dock around it. */
    openPortion() {
      const run = deps.dailyPlan().portion
      if (run === null) return
      deps.closePlan()
      const page = firstPageOf(deps.ayahs(), run)
      if (page !== null) deps.showPage(page)
      dispatchSelection(deps.selection, new SelectRun(run), deps.context)
    },

    learnPortion,
    noteLearned,
    practiseSurah,
    practiseSelection,
    chooseSurah,
    setDailyAyat,
  }
}
