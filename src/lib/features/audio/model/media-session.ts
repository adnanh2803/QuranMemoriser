/** Lock-screen metadata and transport controls, when the platform offers them. */
import type { AudioTrack } from "./audio-types"

export interface MediaSessionActions {
  play(): void
  pause(): void
  previous(): void
  next(): void
}

export function announceTrack(
  track: AudioTrack | null,
  reciterLabel: string,
  actions: MediaSessionActions,
): void {
  if (track === null) return
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.key,
    artist: reciterLabel,
    album: "QuranMemoriser",
  })
  navigator.mediaSession.setActionHandler("play", actions.play)
  navigator.mediaSession.setActionHandler("pause", actions.pause)
  navigator.mediaSession.setActionHandler("previoustrack", actions.previous)
  navigator.mediaSession.setActionHandler("nexttrack", actions.next)
}
