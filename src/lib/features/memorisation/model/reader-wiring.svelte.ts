/**
 * The memorisation feature as the reader wires it: the learned marks, the plan,
 * the review sitting, the spots the reader stumbles on, and the voice that
 * records it.
 *
 * The stores need each other — a learned range's next check is capped by the
 * day's plan's cycle, and the plan is built from the marks — so they are made in
 * one place here, and the reader keeps one line to create them and one to read
 * them. What a sitting puts on screen, the page it turns to and the errors it
 * reports stay with the component that owns them, and arrive as dependencies.
 */
import type { AyahMeta, SelectionRun, SurahSummary } from "../../../domain/schemas"
import type { AudioPlayer } from "../../audio/model/player.svelte"
import type { CommandContext } from "../../mushaf/data/mushaf-repository"
import type { WordLedger } from "../../mushaf/data/word-ledger"
import { planSummaryText, runVersesLabel } from "../../mushaf/model/reader-helpers"
import {
  dispatchSelection,
  SelectRun,
  type SelectionEngine,
} from "../../mushaf/model/selection.svelte"
import type { SyncEngine } from "../../sync/model/sync.svelte"
import type { MemorisationRepository } from "../data/memorisation-repository"
import type { PlanRepository } from "../data/plan-repository"
import type { StruggleRepository } from "../data/struggle-repository"
import { buildDailyPlan, type DailyPlan, firstPageOf } from "./day-plan"
import type { CoverageReport } from "./memorisation-coverage"
import { createPlanActions, type PlanActions } from "./plan-actions"
import { createPracticeHooks, listenTo } from "./practice-audio"
import { PracticeVoice } from "./practice-voice"
import { ReaderMemorisation } from "./reader-memorisation.svelte"
import { ReaderPlan } from "./reader-plan.svelte"
import { ReaderPractice } from "./reader-practice.svelte"
import { ReaderStruggles } from "./reader-struggles.svelte"

/** What the reader gives the memorisation feature, and gets back. */
export interface ReaderWiringDeps {
  memorisation: MemorisationRepository
  plan: PlanRepository
  struggles: StruggleRepository
  selection: SelectionEngine
  player: AudioPlayer
  sync: SyncEngine
  /** The selection commands' context, resolved once playback starts. */
  context: Promise<CommandContext>
  surahs: () => readonly SurahSummary[]
  ayahs: () => readonly AyahMeta[]
  /** The word index, or null until it has loaded. */
  ledger: () => WordLedger | null
  /** Bring a page on screen, for the range a sitting moves to. */
  showPage: (page: number) => void
  /** A sitting is read on the printed page, so the ayah list steps aside. */
  hideList: () => void
  /** The Hifz panel hands the reader back to the page. */
  closePlan: () => void
  onError: (message: string) => void
}

/** The stores and the commands the reader's panel, bar and sheet read. */
export interface ReaderWiring {
  readonly memorisation: ReaderMemorisation
  readonly plan: ReaderPlan
  readonly practice: ReaderPractice
  readonly struggles: ReaderStruggles
  readonly voice: PracticeVoice
  readonly planActions: PlanActions
  /** The day's plan, built from the stores and the verse index on every change. */
  readonly dailyPlan: DailyPlan
  /** Learned coverage, or null until the word index has loaded. */
  readonly coverage: CoverageReport | null
  /** The range on screen, named for the sitting bar; empty with no sitting. */
  readonly practiceLabel: string
  /** The run the sheet hides while it is recorded; null in every other step. */
  readonly veiledRun: SelectionRun | null
  /** The reader menu's line: the streak, what is due, and what comes next. */
  readonly planSummary: string
  /** Bring a reviewed range on screen, then let the reciter play with it. */
  focusMark(run: SelectionRun): void
  /** Play the range on screen through the reciter; the reader recites along. */
  listen(): void
  /** Check the words the reader stumbles on: a sitting over each spot. */
  checkStruggles(): void
  /** Bring one struggled spot on screen and select it. */
  showStruggle(run: SelectionRun): void
  /** Drop a struggle the reader no longer wants checked. */
  forgetStruggle(run: SelectionRun): void
  /** Read the saved marks and the plan; a failure is reported through `onError`. */
  load(): void
}

export function createReaderWiring(deps: ReaderWiringDeps): ReaderWiring {
  const memorisation = new ReaderMemorisation(
    deps.memorisation,
    () => new Date(),
    // Nothing rests longer than one whole revision cycle of the day's plan.
    () => day.pages.cycle,
  )
  const plan = new ReaderPlan(deps.plan)
  const struggles = new ReaderStruggles(deps.struggles)
  const practice = new ReaderPractice({
    onFocus: focusMark,
    onLearn: (run) => planActions.learnRun(run),
    ...createPracticeHooks({
      memorisation,
      plan,
      player: deps.player,
      clearTake: () => voice.clearTake(),
      onError: deps.onError,
    }),
  })
  const voice = new PracticeVoice(
    () => practice,
    () => deps.player,
    deps.sync.takes,
  )

  const day: DailyPlan = $derived.by(() =>
    buildDailyPlan({
      surahs: deps.surahs(),
      wordsPerVerse: memorisation.wordsPerVerse(deps.surahs(), deps.ledger()) ?? [],
      ayahs: deps.ayahs(),
      marks: memorisation.marks,
      settings: plan.settings,
      log: plan.log,
      today: plan.today,
    }),
  )
  const report = $derived(memorisation.report(deps.surahs(), deps.ayahs(), deps.ledger()))
  const label = $derived.by(() => {
    const mark = practice.current
    if (mark === null) return ""
    const verses = runVersesLabel(deps.surahs(), mark)
    // One checked word is named by its slot, since an ayah can hold several.
    return mark.start.word === mark.end.word ? `${verses} · word ${mark.start.word}` : verses
  })
  const veiled = $derived(practice.stage === "record" ? practice.current : null)
  const summary = $derived(planSummaryText(day, plan.streak, deps.surahs()))

  const planActions = createPlanActions({
    plan,
    memorisation,
    practice,
    dailyPlan: () => day,
    surahs: deps.surahs,
    ayahs: deps.ayahs,
    selection: deps.selection,
    context: deps.context,
    showPage: deps.showPage,
    closePlan: deps.closePlan,
    onError: deps.onError,
  })

  /** Bring a reviewed range on screen and clear the sheet of a selection. */
  function focusMark(mark: SelectionRun): void {
    const page = firstPageOf(deps.ayahs(), mark)
    if (page !== null) deps.showPage(page)
    // A sitting is read on the printed page, so the ayah list steps aside.
    deps.hideList()
    deps.selection.clear()
    if (practice.recite) listen()
  }

  /** Play the current range through the reciter; the reader recites along. */
  function listen(): void {
    void playWithReciter()
  }

  async function playWithReciter(): Promise<void> {
    const mark = practice.current
    if (mark === null) return
    voice.silence()
    await listenTo(deps.player, deps.context, deps.surahs(), mark, deps.onError)
  }

  /** Check the words the reader stumbles on, one spot after another. */
  function checkStruggles(): void {
    const queue = struggles.runs
    if (queue.length === 0) return
    deps.closePlan()
    practice.start(queue, plan.settings.repeats)
  }

  /** Bring a struggled spot on screen, selected in the page's own ink. */
  function showStruggle(run: SelectionRun): void {
    const page = firstPageOf(deps.ayahs(), run)
    if (page !== null) deps.showPage(page)
    deps.closePlan()
    deps.hideList()
    deps.selection.clear()
    dispatchSelection(deps.selection, new SelectRun(run), deps.context)
  }

  /** Drop a struggle the reader no longer wants checked. */
  function forgetStruggle(run: SelectionRun): void {
    const error = struggles.remove(run)
    if (error) deps.onError(error)
  }

  /** Read what the device saved, so the panel opens on the reader's own plan. */
  function load(): void {
    const markError = memorisation.load()
    if (markError) deps.onError(markError)
    const planError = plan.load()
    if (planError) deps.onError(planError)
    const struggleError = struggles.load()
    if (struggleError) deps.onError(struggleError)
  }

  return {
    memorisation,
    plan,
    practice,
    struggles,
    voice,
    planActions,
    get dailyPlan() {
      return day
    },
    get coverage() {
      return report
    },
    get practiceLabel() {
      return label
    },
    get veiledRun() {
      return veiled
    },
    get planSummary() {
      return summary
    },
    focusMark,
    listen,
    checkStruggles,
    showStruggle,
    forgetStruggle,
    load,
  }
}
