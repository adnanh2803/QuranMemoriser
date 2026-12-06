/**
 * Playing a learned run through the reader's recitation player, and the hooks
 * that keep a review sitting in step with the stores and the reader's voice.
 *
 * Review and the selection dock share one playlist builder, so the reciter's
 * voice, the clipping of a partial run and the wording on the player all stay
 * the same whichever path started it.
 */
import type { SurahSummary } from "../../../domain/schemas"
import type { AudioPlayer } from "../../audio/model/player.svelte"
import { buildRunPlaylist, runCoversWholeVerses } from "../../audio/model/run-playlist"
import type { MarkGrade, MemorisationMark } from "../data/memorisation-repository"
import type { CommandContext } from "../../mushaf/data/mushaf-repository"
import type { PracticeHooks } from "./reader-practice.svelte"
import { runVersesLabel } from "../../mushaf/model/reader-helpers"
import type { ReaderMemorisation } from "./reader-memorisation.svelte"
import type { ReaderPlan } from "./reader-plan.svelte"
import type { SelectionRun } from "./selection.svelte"

/** Start a reviewed run; failures surface through `onError`. */
export async function playRun(
  player: AudioPlayer,
  context: Promise<CommandContext>,
  surahs: readonly SurahSummary[],
  run: SelectionRun,
  onError: (message: string) => void,
): Promise<void> {
  try {
    const commandContext = await context
    const result = await buildRunPlaylist(
      commandContext,
      run,
      player.reciterId,
      runCoversWholeVerses(commandContext, run),
      runVersesLabel(surahs, run),
    )
    if (!result.ok) {
      onError(result.error)
      return
    }
    player.play(result.tracks, { kind: "review", label: result.label })
  } catch (error) {
    onError(messageOf(error))
  }
}

/**
 * Listen to the reciter for the current range, then let the sitting know it was
 * heard. The flow moves on once the reciter has started, so a reader who skips
 * the audio is never held up by it.
 */
export async function listenTo(
  player: AudioPlayer,
  context: Promise<CommandContext>,
  surahs: readonly SurahSummary[],
  run: SelectionRun,
  onError: (message: string) => void,
  onListened: () => void = () => {},
): Promise<void> {
  await playRun(player, context, surahs, run, onError)
  if (player.source?.kind === "review") onListened()
}

/** What the sitting does with the stores and the audio as it moves. */
export interface PracticeWiringDeps {
  memorisation: ReaderMemorisation
  plan: ReaderPlan
  player: AudioPlayer
  /** Discard the reader's own take for the range that was on screen. */
  clearTake: () => void
  onError: (message: string) => void
}

/**
 * The practice engine's grade and end hooks. Grading records the range's verdict,
 * the rung it leaves and the day's log; ending a sitting stops the reciter it
 * started and drops the take. Bringing a range on screen stays with the reader,
 * which owns the page.
 */
export function createPracticeHooks(
  deps: PracticeWiringDeps,
): Pick<PracticeHooks, "onGrade" | "onLeave" | "onEnd"> {
  return {
    onGrade: (mark: MemorisationMark, grade: MarkGrade) => {
      const markError = deps.memorisation.check(mark, grade)
      if (markError) deps.onError(markError)
      const logError = deps.plan.noteReviewed()
      if (logError) deps.onError(logError)
    },
    onLeave: () => {
      deps.clearTake()
    },
    onEnd: () => {
      if (deps.player.source?.kind === "review") deps.player.stop()
      deps.clearTake()
    },
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
