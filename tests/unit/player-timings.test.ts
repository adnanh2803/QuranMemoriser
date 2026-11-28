import { describe, expect, it, vi } from "vitest"
import type { WordTimingPort } from "../../src/lib/features/audio/data/word-timings"
import { AudioPlayer } from "../../src/lib/features/audio/model/player.svelte"

class FakeAudio {
  src = ""
  crossOrigin: string | null = null
  preload = ""
  playbackRate = 1
  duration = Number.NaN
  readyState = 0
  ended = false
  error = null

  addEventListener(): void {}
  play(): Promise<void> {
    return Promise.resolve()
  }
  pause(): void {}
  load(): void {}
  removeAttribute(name: string): void {
    if (name === "src") this.src = ""
  }
}

function port(supports: boolean, load: () => Promise<unknown>): WordTimingPort {
  return { supports: () => supports, load }
}

describe("player timing status", () => {
  it("marks reciters without word playback as unavailable", async () => {
    const player = new AudioPlayer(
      () => new FakeAudio() as unknown as HTMLAudioElement,
      async () => null,
      port(false, vi.fn()),
    )
    await vi.waitFor(() => expect(player.timingStatus).toBe("unavailable"))
  })

  it("reports ready once timings load", async () => {
    const player = new AudioPlayer(
      () => new FakeAudio() as unknown as HTMLAudioElement,
      async () => null,
      port(true, vi.fn().mockResolvedValue({})),
    )
    await vi.waitFor(() => expect(player.timingStatus).toBe("ready"))
  })

  it("reports a timing load failure", async () => {
    const player = new AudioPlayer(
      () => new FakeAudio() as unknown as HTMLAudioElement,
      async () => null,
      port(true, vi.fn().mockRejectedValue(new Error("offline"))),
    )
    await vi.waitFor(() => expect(player.timingStatus).toBe("error"))
  })

  it("refuses a clipped selection for an unsupported reciter", async () => {
    const supports = vi.fn((id: string) => id !== "sudais")
    const player = new AudioPlayer(
      () => new FakeAudio() as unknown as HTMLAudioElement,
      async () => null,
      { supports, load: vi.fn().mockResolvedValue({}) },
    )
    player.play([{ key: "1:1", surah: 1, ayah: 1, startSeconds: 1, endSeconds: 2 }], {
      kind: "selection",
      label: "words",
    })
    player.setReciter("sudais")
    expect(player.error).toContain("Word-level playback is unavailable")
    expect(player.reciterId).not.toBe("sudais")
    expect(supports).toHaveBeenCalledWith("sudais")
  })
})
