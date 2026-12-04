/**
 * The reader's own voice during a review sitting.
 *
 * One take per range: the words are hidden while it is recorded, and playing it
 * back beside the revealed text is where the mistakes show. Recitation and the
 * reader's voice never run together, and a take belongs to the range it was
 * made on, so moving on drops it.
 */
import type { AudioPlayer } from "../../audio/model/player.svelte"
import { MicrophoneRecorder } from "../data/microphone-recorder"
import { PracticeRecorder } from "./practice-recorder.svelte"
import type { ReaderPractice } from "./reader-practice.svelte"

export class PracticeVoice {
  readonly recorder: PracticeRecorder

  constructor(
    private readonly practice: () => ReaderPractice,
    private readonly player: () => AudioPlayer,
    recorder: PracticeRecorder = new PracticeRecorder(new MicrophoneRecorder()),
  ) {
    this.recorder = recorder
  }

  /** Record, or stop the capture in progress. The reciter is silenced first. */
  toggle(): void {
    if (this.recorder.state === "recording") {
      void this.recorder.stop()
      return
    }
    const player = this.player()
    if (player.active) player.stop()
    void this.recorder.start()
  }

  /** Revealing finishes the take, so the text appears beside a whole attempt. */
  reveal(): void {
    if (this.recorder.state === "recording") void this.recorder.stop()
    this.practice().reveal()
  }

  /** Recitation and the reader's voice do not run together. */
  setRecite(enabled: boolean): void {
    if (enabled) {
      this.recorder.stopPlayback()
      if (this.recorder.state === "recording") void this.recorder.stop()
    }
    this.practice().setRecite(enabled)
  }

  /** The sitting moved to another range: the take goes with the one it was for. */
  clearTake(): void {
    if (this.recorder.state === "recording") this.recorder.cancel()
    this.recorder.clear()
  }
}
