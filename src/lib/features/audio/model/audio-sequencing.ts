/** Pure rules for walking and timing a playlist. No media or DOM state here. */
import type { AudioTrack, RepeatMode } from "./audio-types"

export type FinishAction = { kind: "load"; index: number } | { kind: "stop"; position: number }

/** Progress through the current clip, from 0 to 1. */
export function clipProgress(track: AudioTrack | null, position: number, duration: number): number {
  if (track === null) return 0
  const start = track.startSeconds ?? 0
  const end = track.endSeconds ?? duration
  return end > start ? Math.max(0, Math.min(1, (position - start) / (end - start))) : 0
}

export function clipElapsed(track: AudioTrack | null, position: number): number {
  return Math.max(0, position - (track?.startSeconds ?? 0))
}

export function clipDuration(track: AudioTrack | null, duration: number): number {
  if (track?.endSeconds === undefined) return duration
  return Math.max(0, track.endSeconds - (track.startSeconds ?? 0))
}

/** A selection used word clips, so switching to an unsupported reciter is unsafe. */
export function hasClippedTracks(tracks: readonly AudioTrack[]): boolean {
  return tracks.some((track) => track.startSeconds !== undefined || track.endSeconds !== undefined)
}

/** Bounded playlist step; null when the edge was reached. */
export function stepIndex(index: number, delta: number, length: number): number | null {
  const target = index + delta
  return target >= 0 && target < length ? target : null
}

/** Where to go when a track ends, honouring the repeat mode. */
export function finishAction(
  index: number,
  length: number,
  repeatMode: RepeatMode,
  endSeconds: number | undefined,
  duration: number,
): FinishAction | null {
  if (index < 0) return null
  if (repeatMode === "track") return { kind: "load", index }
  if (index < length - 1) return { kind: "load", index: index + 1 }
  if (repeatMode === "playlist") return { kind: "load", index: 0 }
  return { kind: "stop", position: endSeconds ?? duration }
}

/** The seekable window of the current clip, or null before metadata exists. */
export function seekWindow(
  track: AudioTrack | null,
  duration: number,
): { start: number; end: number } | null {
  if (track === null) return null
  const start = track.startSeconds ?? 0
  const end = track.endSeconds ?? duration
  return end > start ? { start, end } : null
}

export function seekTarget(
  track: AudioTrack | null,
  duration: number,
  seconds: number,
): number | null {
  const window = seekWindow(track, duration)
  if (window === null) return null
  return Math.max(window.start, Math.min(window.end, seconds))
}
