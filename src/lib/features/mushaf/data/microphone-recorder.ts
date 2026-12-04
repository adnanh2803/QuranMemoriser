/**
 * Capturing the reader's own voice while a learned range is hidden.
 *
 * The microphone is a browser boundary, so it lives here behind `RecorderPort`:
 * the practice model can be driven by a fake, and nothing in `model/` reaches
 * for `getUserMedia` or `MediaRecorder`. Nothing is uploaded — the capture stays
 * an object URL in the tab until the range is left.
 */

/** A captured attempt, ready to play back or to keep on another device. */
export interface VoiceRecording {
  /** Object URL of the captured audio; hand it back to `release` when done. */
  url: string
  /** How long the capture ran, in milliseconds. */
  durationMs: number
  /** The capture itself, for uploading when sync is on. */
  blob: Blob
}

export interface RecorderPort {
  /** Whether this browser can capture audio at all. */
  readonly supported: boolean
  /** Ask for the microphone and start capturing; rejects when refused. */
  start(): Promise<void>
  /** Stop capturing; null when nothing usable was captured. */
  stop(): Promise<VoiceRecording | null>
  /** Abandon the capture and let the microphone go. */
  cancel(): void
  /** Release a recording's object URL. */
  release(url: string): void
}

export class MicrophoneRecorder implements RecorderPort {
  #stream: MediaStream | null = null
  #recorder: MediaRecorder | null = null
  #chunks: Blob[] = []
  #startedAt = 0

  get supported(): boolean {
    return (
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      typeof MediaRecorder !== "undefined"
    )
  }

  async start(): Promise<void> {
    if (!this.supported) throw new Error("Recording is not available in this browser")
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    this.#stream = stream
    this.#chunks = []
    this.#startedAt = Date.now()
    const recorder = new MediaRecorder(stream)
    this.#recorder = recorder
    recorder.addEventListener("dataavailable", (event: BlobEvent) => {
      if (event.data.size > 0) this.#chunks.push(event.data)
    })
    recorder.start()
  }

  stop(): Promise<VoiceRecording | null> {
    const recorder = this.#recorder
    if (recorder === null || recorder.state === "inactive") return Promise.resolve(null)
    const durationMs = Date.now() - this.#startedAt
    return new Promise((resolve) => {
      recorder.addEventListener(
        "stop",
        () => {
          const blob = new Blob(this.#chunks, { type: recorder.mimeType || "audio/webm" })
          this.teardown()
          if (blob.size === 0) resolve(null)
          else resolve({ url: URL.createObjectURL(blob), durationMs, blob })
        },
        { once: true },
      )
      recorder.stop()
    })
  }

  cancel(): void {
    const recorder = this.#recorder
    if (recorder !== null && recorder.state !== "inactive") {
      recorder.ondataavailable = null
      recorder.stop()
    }
    this.teardown()
  }

  release(url: string): void {
    if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url)
  }

  /** Let the microphone go: a live track keeps the recording indicator on. */
  private teardown(): void {
    for (const track of this.#stream?.getTracks() ?? []) track.stop()
    this.#stream = null
    this.#recorder = null
    this.#chunks = []
  }
}
