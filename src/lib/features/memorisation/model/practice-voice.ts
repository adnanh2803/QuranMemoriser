/**
 * The reader's own voice during a review sitting.
 *
 * One take per range: the words are hidden while it is recorded, and playing it
 * back beside the revealed text is where the mistakes show. Recitation and the
 * reader's voice never run together, and a take belongs to the range it was
 * made on, so moving on drops it.
 *
 * With sync on, a finished take is handed to `TakeSync`, and a range with no
 * take here can pick up the one made on another device.
 */
import type { SelectionRun } from "../../../domain/schemas"
import type { AudioPlayer } from "../../audio/model/player.svelte"
import { MicrophoneRecorder, type VoiceRecording } from "../data/microphone-recorder"
import { PracticeRecorder } from "./practice-recorder.svelte"
import type { ReaderPractice } from "./reader-practice.svelte"

/** Where a take goes and comes from while sync is on. */
export interface TakeSync {
  /** Keep a just-finished take for its range on another device. */
  save: (mark: SelectionRun, recording: VoiceRecording) => void
  /** Load the take made for a range on another device, or null. */
  load: (mark: SelectionRun) => Promise<VoiceRecording | null>
}

export class PracticeVoice {
  readonly recorder: PracticeRecorder

  constructor(
    private readonly practice: () => ReaderPractice,
    private readonly player: () => AudioPlayer,
    private readonly takes: TakeSync | null = null,
    recorder: PracticeRecorder = new PracticeRecorder(new MicrophoneRecorder()),
  ) {
    this.recorder = recorder
  }

  /** Record, or stop the capture in progress. The reciter is silenced first. */
  toggle(): void {
    if (this.recorder.state === "recording") {
      void this.stopRecording()
      return
    }
    const player = this.player()
    if (player.active) player.stop()
    void this.recorder.start()
  }

  /** Revealing finishes the take, so the text appears beside a whole attempt. */
  reveal(): void {
    if (this.recorder.state === "recording") void this.stopRecording()
    this.practice().reveal()
    void this.loadTake()
  }

  /** Recitation and the reader's voice do not run together. */
  setRecite(enabled: boolean): void {
    if (enabled) this.silence()
    this.practice().setRecite(enabled)
  }

  /** Stop the reader's own playback and any capture before the reciter plays. */
  silence(): void {
    this.recorder.stopPlayback()
    if (this.recorder.state === "recording") void this.stopRecording()
  }

  /** The sitting moved to another range: the take goes with the one it was on. */
  clearTake(): void {
    if (this.recorder.state === "recording") this.recorder.cancel()
    this.recorder.clear()
  }

  private async stopRecording(): Promise<void> {
    await this.recorder.stop()
    const take = this.recorder.latest
    const mark = this.practice().current
    if (this.takes !== null && take !== null && mark !== null) this.takes.save(mark, take)
  }

  private async loadTake(): Promise<void> {
    const takes = this.takes
    const mark = this.practice().current
    if (takes === null || mark === null || this.recorder.hasRecording) return
    const recording = await takes.load(mark)
    if (recording !== null && !this.recorder.hasRecording) this.recorder.adopt(recording)
  }
}
