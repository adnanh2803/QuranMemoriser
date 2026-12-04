import type { VerseKey } from "../../../domain/schemas"

/** One playable ayah, addressed the way the mushaf prints it. */
export interface AudioTrack {
  key: VerseKey
  surah: number
  ayah: number
  /** Optional clip bounds in seconds for word-range playback. */
  startSeconds?: number
  endSeconds?: number
}

/** What a playlist was started from, shown under the current ayah. */
export interface AudioSource {
  kind: "selection" | "review" | "surah" | "juz"
  label: string
}

export type RepeatMode = "off" | "track" | "playlist"
export type TimingStatus = "loading" | "ready" | "unavailable" | "error"
