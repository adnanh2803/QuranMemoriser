/**
 * Playing a learned run through the reader's recitation player.
 *
 * Review and the selection dock share one playlist builder, so the reciter's
 * voice, the clipping of a partial run and the wording on the player all stay
 * the same whichever path started it.
 */
import type { SurahSummary } from "../../../domain/schemas"
import type { AudioPlayer } from "../../audio/model/player.svelte"
import { buildRunPlaylist, runCoversWholeVerses } from "../../audio/model/run-playlist"
import type { CommandContext } from "../data/mushaf-repository"
import { runVersesLabel } from "./reader-helpers"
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

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
