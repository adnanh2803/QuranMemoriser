import { describe, expect, it } from "vitest"
import {
  clipDuration,
  clipElapsed,
  clipProgress,
  finishAction,
  hasClippedTracks,
  seekTarget,
  seekWindow,
  stepIndex,
} from "../../src/lib/features/audio/model/audio-sequencing"
import type { AudioTrack } from "../../src/lib/features/audio/model/audio-types"

const track: AudioTrack = { key: "1:1", surah: 1, ayah: 1 }

describe("clip timing", () => {
  it("clamps progress inside a whole ayah", () => {
    expect(clipProgress(track, -2, 10)).toBe(0)
    expect(clipProgress(track, 5, 10)).toBe(0.5)
    expect(clipProgress(track, 20, 10)).toBe(1)
    expect(clipProgress(null, 5, 10)).toBe(0)
  })

  it("measures a clipped word range from its first word", () => {
    const clipped: AudioTrack = { ...track, startSeconds: 2, endSeconds: 5 }
    expect(clipElapsed(clipped, 3)).toBe(1)
    expect(clipElapsed(track, -1)).toBe(0)
    expect(clipDuration(clipped, 100)).toBe(3)
    expect(clipDuration(track, 100)).toBe(100)
  })
})

describe("playlist walking", () => {
  it("bounds steps at both ends", () => {
    expect(stepIndex(0, -1, 3)).toBeNull()
    expect(stepIndex(0, 1, 3)).toBe(1)
    expect(stepIndex(2, 1, 3)).toBeNull()
  })

  it("advances, repeats, and stops according to repeat mode", () => {
    expect(finishAction(0, 3, "off", undefined, 10)).toEqual({ kind: "load", index: 1 })
    expect(finishAction(0, 3, "track", undefined, 10)).toEqual({ kind: "load", index: 0 })
    expect(finishAction(2, 3, "playlist", undefined, 10)).toEqual({ kind: "load", index: 0 })
    expect(finishAction(2, 3, "off", undefined, 10)).toEqual({ kind: "stop", position: 10 })
    expect(finishAction(2, 3, "off", 4, 10)).toEqual({ kind: "stop", position: 4 })
    expect(finishAction(-1, 3, "off", undefined, 10)).toBeNull()
  })

  it("detects word clips before a reciter switch", () => {
    expect(hasClippedTracks([track])).toBe(false)
    expect(hasClippedTracks([track, { ...track, endSeconds: 4 }])).toBe(true)
  })
})

describe("seeking", () => {
  it("seeks only inside the current clip window", () => {
    const clipped: AudioTrack = { ...track, startSeconds: 2, endSeconds: 5 }
    expect(seekWindow(clipped, 100)).toEqual({ start: 2, end: 5 })
    expect(seekTarget(clipped, 100, 0)).toBe(2)
    expect(seekTarget(clipped, 100, 4)).toBe(4)
    expect(seekTarget(clipped, 100, 9)).toBe(5)
    expect(seekWindow(track, 0)).toBeNull()
    expect(seekTarget(null, 10, 5)).toBeNull()
  })
})
