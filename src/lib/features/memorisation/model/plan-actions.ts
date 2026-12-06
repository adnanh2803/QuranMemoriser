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
  /** Learn the range just recited in a learning sitting, and count it. */
  learnRun: (run: SelectionRun) => void
  /** Choose the plan's surah, its daily ayat or its repeats; a bad value is reported. */
  chooseSurah: (surah: number | null) => void
  setDailyAyat: (ayat: number) => void
  setRepeats: (repeats: number) => void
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

  /**
   * Revise a surah from its first due range. A surah with nothing learned is
   * not an error: the plan moves to it, its next new portion is shown, and that
   * portion is selected, so the Learned action is already waiting on the page.
   */
  function practiseSurah(surah: number): void {
    const marks = surahReview(deps.memorisation.marks, surah, deps.plan.today)
    deps.closePlan()
    if (marks.length > 0) {
      deps.practice.start(marks, deps.plan.settings.repeats)
      return
    }
    const chosen = deps.plan.setSurah(surah)
    if (chosen) deps.onError(chosen)
    const portion = deps.dailyPlan().portion
    if (portion === null) {
      const first = deps.ayahs().find((ayah) => ayah.surah === surah)
      if (first) deps.showPage(first.page)
      return
    }
    const page = firstPageOf(deps.ayahs(), portion)
    if (page !== null) deps.showPage(page)
    dispatchSelection(deps.selection, new SelectRun(portion), deps.context)
  }

  function practiseSelection(): void {
    const run = deps.selection.run
    if (run === null) return
    // A selection anywhere inside a learned range revises that range: the reader
    // points at the passage, so the range that holds it is what comes up.
    const marks = reviewFrom(deps.memorisation.marks, run)
    // Nothing learned yet in sight: Practise starts a learning sitting over the
    // selection itself, so pressing it always does something.
    if (marks.length === 0) {
      deps.practice.startLearn(run)
      return
    }
    deps.practice.start(marks, deps.plan.settings.repeats)
  }

  /** Learn the range just recited in a learning sitting, and count it. */
  function learnRun(run: SelectionRun): void {
    const error = deps.memorisation.add(run)
    if (error) {
      deps.onError(error)
      return
    }
    noteLearned(run)
  }

  function chooseSurah(surah: number | null): void {
    const error = deps.plan.setSurah(surah)
    if (error) deps.onError(error)
  }

  function setDailyAyat(ayat: number): void {
    const error = deps.plan.setDailyAyat(ayat)
    if (error) deps.onError(error)
  }

  function setRepeats(repeats: number): void {
    const error = deps.plan.setRepeats(repeats)
    if (error) deps.onError(error)
  }

  return {
    startReview() {
      deps.closePlan()
      deps.practice.start(deps.dailyPlan().due, deps.plan.settings.repeats)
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
    learnRun,
    chooseSurah,
    setDailyAyat,
    setRepeats,
  }
}
