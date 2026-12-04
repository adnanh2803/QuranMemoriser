/**
 * Shared selection-to-playlist preparation. The selection banner uses it when
 * starting playback; the reader uses it again when the selection changes under
 * an open player, so both paths agree on clipping, wording and reciter support.
 *
 * The run itself is built by `buildRunPlaylist`, which the practice bar also
 * uses for a reviewed range.
 */
import type { CommandContext } from "../../mushaf/data/mushaf-repository"
import type { SelectionEngine } from "../../mushaf/model/selection.svelte"
import type { AudioTrack } from "./player.svelte"
import { buildRunPlaylist } from "./run-playlist"

/** Short wording for the selection itself, without the word "selected". */
export function selectionSummary(selection: SelectionEngine): string {
  if (!selection.wholeVerses) {
    return `${selection.size} ${selection.size === 1 ? "word" : "words"}`
  }
  const keys = selection.verseKeys()
  return keys.length === 1 ? (keys[0] ?? "Selection") : `${keys.length} verses`
}

/** Wording used by the selection dock and the player's selection label. */
export function selectionPlaybackLabel(selection: SelectionEngine): string {
  return `${selectionSummary(selection)} selected`
}

export type SelectionPlaylistResult =
  | { ok: true; tracks: AudioTrack[]; label: string }
  | { ok: false; error: string }
  | null

/**
 * Build the playlist for the current selection and reciter. Returns null while
 * a start is only pending; a failure carries a short message for the player.
 */
export async function buildSelectionPlaylist(
  context: Promise<CommandContext>,
  selection: SelectionEngine,
  reciterId: string,
): Promise<SelectionPlaylistResult> {
  const run = selection.run
  if (run === null) return null
  if (selection.verseKeys().length === 0) return null
  const commandContext = await context
  return buildRunPlaylist(
    commandContext,
    run,
    reciterId,
    selection.wholeVerses,
    selectionPlaybackLabel(selection),
  )
}
