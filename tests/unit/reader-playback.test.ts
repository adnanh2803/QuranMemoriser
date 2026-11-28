import { describe, expect, it, vi } from "vitest"
import type { AudioPlayer } from "../../src/lib/features/audio/model/player.svelte"
import { ReaderPlayback } from "../../src/lib/features/mushaf/model/reader-playback.svelte"

function player(): { instance: AudioPlayer; stop: ReturnType<typeof vi.fn> } {
  const stop = vi.fn()
  return { instance: { stop } as unknown as AudioPlayer, stop }
}

describe("ReaderPlayback", () => {
  it("stops a selection playlist when the selection changes", () => {
    const { instance, stop } = player()
    const playback = new ReaderPlayback(instance)
    playback.syncSelection(true, 1, true)
    expect(stop).toHaveBeenCalledTimes(1)

    playback.syncSelection(true, 1, true)
    expect(stop).toHaveBeenCalledTimes(1)

    playback.syncSelection(false, 2, true)
    playback.syncSelection(true, 2, true)
    expect(stop).toHaveBeenCalledTimes(2)
  })

  it("does not stop the playlist the banner just started", () => {
    const { instance, stop } = player()
    const playback = new ReaderPlayback(instance)
    playback.noteStarted()
    playback.syncSelection(true, 3, true)
    expect(stop).not.toHaveBeenCalled()

    playback.syncSelection(true, 4, true)
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it("resets its memory when the selection is cleared", () => {
    const { instance, stop } = player()
    const playback = new ReaderPlayback(instance)
    playback.syncSelection(true, 1, true)
    playback.syncSelection(true, 1, false)
    playback.syncSelection(true, 1, true)
    expect(stop).toHaveBeenCalledTimes(2)
  })
})
