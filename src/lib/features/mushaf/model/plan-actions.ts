/**
 * The plan's commands: start a review sitting, show the proposed portion, learn
 * it. They join three stores — the plan, the learned marks and the day's log —
 * so they belong here rather than in the component that renders the button.
 */
import type { AyahMeta, SelectionRun, SurahSummary } from "../../../domain/schemas"
import type { CommandContext } from "../data/mushaf-repository"
import { type DailyPlan, firstPageOf } from "./plan-portion"
import type { ReaderMemorisation } from "./reader-memorisation.svelte"
import type { ReaderPlan } from "./reader-plan.svelte"
import type { ReaderPractice } from "./reader-practice.svelte"
import { runVerseCount } from "./reader-helpers"
import { dispatchSelection, SelectRun, type SelectionEngine } from "./selection.svelte"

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
  }
}
