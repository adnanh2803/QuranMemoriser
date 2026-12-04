/**
 * Playlist for one printed run: a learned range being reviewed, or any selection
 * handed over as a run.
 *
 * The selection banner and the practice bar both start playback this way, so
 * clipping, wording and reciter support cannot drift between them. A run that
 * covers its verses from the first word to the verse-end medallion is played
 * whole; a partial run is clipped with the reciter's word timings.
 */
import { verseKey } from "../../../domain/schemas"
import type { CommandContext } from "../../mushaf/data/mushaf-repository"
import type { SelectionRun } from "../../mushaf/model/selection.svelte"
import { reciterById } from "../data/audio-repository"
import { hasWordTimings, wordTimingsFor } from "../data/word-timings"
import type { AudioTrack } from "./player.svelte"
import { tracksForKeys, tracksForSelection } from "./playlists"

export type RunPlaylistResult =
  | { ok: true; tracks: AudioTrack[]; label: string }
  | { ok: false; error: string }

/** Build the playlist for a run, clipped to its words when it is partial. */
export async function buildRunPlaylist(
  context: CommandContext,
  run: SelectionRun,
  reciterId: string,
  wholeVerses: boolean,
  label: string,
): Promise<RunPlaylistResult> {
  const from = context.indexOf(verseKey(run.start.surah, run.start.ayah))
  const to = context.indexOf(verseKey(run.end.surah, run.end.ayah))
  if (from === undefined || to === undefined) {
    return { ok: false, error: "No playable verses in this run" }
  }
  const keys = context.keysBetween(Math.min(from, to), Math.max(from, to))
  const tracks = tracksForKeys(context, keys)
  if (tracks.length === 0) return { ok: false, error: "No playable verses in this run" }
  if (wholeVerses) return { ok: true, tracks, label }

  if (!hasWordTimings(reciterId)) {
    return {
      ok: false,
      error: `Word-level playback is unavailable for ${reciterById(reciterId).label}`,
    }
  }
  const timings = await wordTimingsFor(reciterId)
  const clipped = tracksForSelection(context, keys, run, timings)
  if (!clipped) return { ok: false, error: "Word timing is unavailable for part of this run" }
  return { ok: true, tracks: clipped, label }
}

/** Whether a run covers whole verses: first word to the verse-end medallion. */
export function runCoversWholeVerses(context: CommandContext, run: SelectionRun): boolean {
  if (run.start.word !== 1) return false
  const total = context.verseWordCount(verseKey(run.end.surah, run.end.ayah))
  return total !== undefined && run.end.word >= total
}
