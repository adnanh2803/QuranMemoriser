import { describe, expect, it } from "vitest"
import type {
  RecorderPort,
  VoiceRecording,
} from "../../src/lib/features/memorisation/data/microphone-recorder"
import { PracticeRecorder } from "../../src/lib/features/memorisation/model/practice-recorder.svelte"

/** A recorder port that hands back one fixed attempt. */
function createPort(recording: VoiceRecording | null = createTake()) {
  const calls = { start: 0, stop: 0, cancel: 0, released: [] as string[] }
  let supported = true
  const port: RecorderPort = {
    get supported() {
      return supported
    },
    start: async () => {
      calls.start += 1
    },
    stop: async () => {
      calls.stop += 1
      return recording
    },
    cancel: () => {
      calls.cancel += 1
    },
    release: (url) => {
      calls.released.push(url)
    },
  }
  return {
    calls,
    port,
    refuse() {
      supported = false
    },
  }
}

function createTake(): VoiceRecording {
  return { url: "blob:take", durationMs: 4200, blob: new Blob() }
}

/** A fake audio element: play resolves and never fires "ended" on its own. */
function createAudio() {
  const audio = {
    src: "",
    paused: true,
    playCount: 0,
    removed: 0,
    onended: null as (() => void) | null,
    onpause: null as (() => void) | null,
    play() {
      this.playCount += 1
      this.paused = false
      return Promise.resolve()
    },
    pause() {
      this.paused = true
    },
    removeAttribute() {
      this.removed += 1
    },
  }
  return audio
}

function model(recording: VoiceRecording | null = createTake()) {
  const { port, calls, refuse } = createPort(recording)
  const audio = createAudio()
  const recorder = new PracticeRecorder(port, () => audio as unknown as HTMLAudioElement)
  return { recorder, calls, audio, refuse }
}

describe("PracticeRecorder", () => {
  it("starts idle and offers a microphone when the browser has one", () => {
    const { recorder } = model()
    expect(recorder.state).toBe("idle")
    expect(recorder.supported).toBe(true)
    expect(recorder.hasRecording).toBe(false)
  })

  it("captures an attempt and keeps its length", async () => {
    const { recorder, calls } = model()
    await recorder.start()
    expect(recorder.state).toBe("recording")
    expect(calls.start).toBe(1)

    await recorder.stop()
    expect(recorder.state).toBe("ready")
    expect(recorder.hasRecording).toBe(true)
    expect(recorder.durationMs).toBe(4200)
  })

  it("drops an attempt that captured nothing", async () => {
    const { recorder } = model(null)
    await recorder.start()
    await recorder.stop()
    expect(recorder.state).toBe("idle")
    expect(recorder.hasRecording).toBe(false)
    expect(recorder.error).toBe("Nothing was recorded")
  })

  it("reports a refused microphone instead of throwing", async () => {
    const port: RecorderPort = {
      supported: true,
      start: async () => {
        throw new Error("Permission denied")
      },
      stop: async () => null,
      cancel: () => {},
      release: () => {},
    }
    const recorder = new PracticeRecorder(port)

    await expect(recorder.start()).resolves.toBeUndefined()
    expect(recorder.state).toBe("idle")
    expect(recorder.error).toBe("Permission denied")
  })

  it("says so when the browser has no microphone support", async () => {
    const { recorder, refuse } = model()
    refuse()
    expect(recorder.supported).toBe(false)
    // An unsupported port still refuses through start().
    const port: RecorderPort = {
      supported: false,
      start: async () => {
        throw new Error("Recording is not available in this browser")
      },
      stop: async () => null,
      cancel: () => {},
      release: () => {},
    }
    const unsupported = new PracticeRecorder(port)
    await unsupported.start()
    expect(unsupported.error).toBe("Recording is not available in this browser")
  })

  it("plays the attempt and pauses it again", async () => {
    const { recorder, audio } = model()
    await recorder.start()
    await recorder.stop()

    recorder.togglePlayback()
    expect(recorder.playing).toBe(true)
    expect(audio.playCount).toBe(1)
    expect(audio.src).toBe("blob:take")

    recorder.togglePlayback()
    expect(recorder.playing).toBe(false)
    expect(audio.paused).toBe(true)
  })

  it("stops the playback when the attempt is dropped", async () => {
    const { recorder, calls, audio } = model()
    await recorder.start()
    await recorder.stop()
    recorder.togglePlayback()

    recorder.clear()
    expect(recorder.playing).toBe(false)
    expect(recorder.hasRecording).toBe(false)
    expect(calls.released).toEqual(["blob:take"])
    expect(audio.removed).toBe(1)
  })

  it("gives up a capture in progress", async () => {
    const { recorder, calls } = model()
    await recorder.start()
    recorder.cancel()
    expect(calls.cancel).toBe(1)
    expect(recorder.state).toBe("idle")
    expect(recorder.hasRecording).toBe(false)
  })

  it("takes a fresh attempt over the old one", async () => {
    const { recorder, calls } = model()
    await recorder.start()
    await recorder.stop()
    await recorder.start()
    expect(calls.released).toEqual(["blob:take"])
    expect(recorder.state).toBe("recording")
  })
})
