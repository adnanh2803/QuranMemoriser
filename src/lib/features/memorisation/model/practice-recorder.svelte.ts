/**
 * The reader's own recitation of the range under review.
 *
 * One attempt per range: recording, then playing it back beside the revealed
 * text is the whole point — the reader hears where the words went wrong. The
 * capture itself lives in `data/`, injected as `RecorderPort`; the audio
 * element is injected the same way the player takes it, so this class can be
 * exercised without a DOM.
 */
import type { RecorderPort, VoiceRecording } from "../data/microphone-recorder"

export type RecorderState = "idle" | "recording" | "ready"

export class PracticeRecorder {
  state = $state<RecorderState>("idle")
  /** The captured attempt is playing back. */
  playing = $state(false)
  error = $state<string | null>(null)
  /** Length of the attempt, in milliseconds. */
  durationMs = $state(0)
  /** The attempt just captured, ready to play back beside the text. */
  take = $state<VoiceRecording | null>(null)

  #audio: HTMLAudioElement | null = null
  #loadedUrl: string | null = null

  constructor(
    private readonly port: RecorderPort,
    private readonly createAudio: () => HTMLAudioElement = () => new Audio(),
  ) {}

  get supported(): boolean {
    return this.port.supported
  }

  get hasRecording(): boolean {
    return this.take !== null
  }

  /** The attempt just captured, for a sync to keep on another device. */
  get latest(): VoiceRecording | null {
    return this.take
  }

  /** Play a take made on another device, as if it had just been recorded. */
  adopt(recording: VoiceRecording): void {
    if (this.state === "recording") this.port.cancel()
    this.stopPlayback()
    if (this.take !== null) this.port.release(this.take.url)
    this.take = recording
    this.durationMs = recording.durationMs
    this.state = "ready"
  }

  /** Ask for the microphone and start capturing a fresh attempt. */
  async start(): Promise<void> {
    if (this.state === "recording") return
    try {
      await this.port.start()
      this.clear()
      this.error = null
      this.state = "recording"
    } catch (error) {
      this.state = "idle"
      this.error = messageOf(error, "Microphone unavailable")
    }
  }

  /** Stop capturing and keep the attempt for playback. */
  async stop(): Promise<void> {
    if (this.state !== "recording") return
    try {
      const recording = await this.port.stop()
      if (recording === null) {
        this.state = "idle"
        this.error = "Nothing was recorded"
        return
      }
      this.clear()
      this.take = recording
      this.durationMs = recording.durationMs
      this.state = "ready"
    } catch (error) {
      this.state = "idle"
      this.error = messageOf(error, "Recording failed")
    }
  }

  /** Play the attempt, or pause it where it is. */
  togglePlayback(): void {
    const recording = this.take
    if (recording === null) return
    const audio = this.audio()
    if (this.playing) {
      audio.pause()
      this.playing = false
      return
    }
    if (this.#loadedUrl !== recording.url) {
      audio.src = recording.url
      this.#loadedUrl = recording.url
    }
    this.playing = true
    void audio.play().catch(() => {
      this.playing = false
      this.error = "Playback could not start"
    })
  }

  stopPlayback(): void {
    if (!this.playing) return
    this.#audio?.pause()
    this.playing = false
  }

  /** Drop the attempt; called when the sitting moves to another range. */
  clear(): void {
    this.stopPlayback()
    if (this.#audio !== null) {
      this.#audio.removeAttribute("src")
      this.#loadedUrl = null
    }
    if (this.take !== null) this.port.release(this.take.url)
    this.take = null
    this.durationMs = 0
    if (this.state !== "recording") this.state = "idle"
  }

  /** Give up on a capture in progress. */
  cancel(): void {
    this.port.cancel()
    this.state = "idle"
    this.error = null
  }

  private audio(): HTMLAudioElement {
    if (this.#audio === null) {
      const audio = this.createAudio()
      audio.onended = () => {
        this.playing = false
      }
      audio.onpause = () => {
        this.playing = false
      }
      this.#audio = audio
    }
    return this.#audio
  }
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message !== "" ? error.message : fallback
}
