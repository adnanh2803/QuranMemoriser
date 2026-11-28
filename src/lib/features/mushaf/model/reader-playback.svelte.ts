/** Keep a standing selection from cutting short the recitation it started. */
import type { AudioPlayer } from "../../audio/model/player.svelte"

export class ReaderPlayback {
  private lastSelectionRevision = -1
  private suppressSelectionPlay = false

  constructor(private readonly player: AudioPlayer) {}

  /** The banner started a selection playlist; don't stop it on the same revision. */
  noteStarted(): void {
    this.suppressSelectionPlay = true
  }

  /** A changed selection stops playback instead of auto-playing or repeating. */
  syncSelection(isSelectionPlaylist: boolean, revision: number, hasRun: boolean): void {
    if (!isSelectionPlaylist || !hasRun) {
      this.lastSelectionRevision = -1
      return
    }
    if (revision === this.lastSelectionRevision) return
    if (this.suppressSelectionPlay) {
      this.suppressSelectionPlay = false
      this.lastSelectionRevision = revision
      return
    }
    this.lastSelectionRevision = revision
    this.player.stop()
  }
}
