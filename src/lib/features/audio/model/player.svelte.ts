/**
 * The audio player: one hidden HTMLAudioElement walking a playlist of
 * per-ayah files, advancing on ended and retaining the final track when done.
 * State lives in runes so the bar re-renders; the element is created
 * lazily on first play and kept across playlists — iOS only chains further
 * playback from an element that has already played under a user gesture.
 *
 * Playlist rules, media plumbing, and lock-screen metadata live in small
 * siblings; this class is the state machine that joins them.
 */
import { ayahUrl, reciterById, storedReciterId } from "../data/audio-repository"
import { type WordTimingPort, wordTimingPort } from "../data/word-timings"
import {
  clipDuration,
  clipElapsed,
  clipProgress,
  finishAction,
  hasClippedTracks,
  seekTarget,
  seekWindow,
  stepIndex,
} from "./audio-sequencing"
import type { AudioSource, AudioTrack, RepeatMode, TimingStatus } from "./audio-types"
import { announceTrack } from "./media-session"
import { PlayerElement } from "./player-element"

export type { AudioSource, AudioTrack, RepeatMode, TimingStatus } from "./audio-types"

export class AudioPlayer {
  tracks = $state<AudioTrack[]>([])
  /** 0-based position in tracks; -1 while nothing is loaded. */
  index = $state(-1)
  playing = $state(false)
  loading = $state(false)
  position = $state(0)
  duration = $state(0)
  playbackRate = $state(1)
  repeatMode = $state<RepeatMode>("off")
  reciterId = $state(storedReciterId())
  timingStatus = $state<TimingStatus>("loading")
  source = $state<AudioSource | null>(null)
  error = $state<string | null>(null)

  #media: PlayerElement
  #timings: WordTimingPort
  #localSource: (url: string) => Promise<string | null>
  #finishedIndex = -1
  #sourceUrl: string | null = null
  #sourceIsLocal = false
  #localAttempted = false
  #loadId = 0
  #objectUrl: string | null = null

  /**
   * The element factory and local source resolver are injectable so tests can
   * drive fakes. The timing port lets tests avoid the real timing fetch too.
   */
  constructor(
    createElement: () => HTMLAudioElement = () => new Audio(),
    localSource: (url: string) => Promise<string | null> = async () => null,
    timings: WordTimingPort = wordTimingPort,
  ) {
    this.#localSource = localSource
    this.#timings = timings
    this.#media = new PlayerElement(createElement, {
      onPlaying: () => {
        this.loading = false
        this.playing = true
        this.error = null
        this.announce()
      },
      onPause: (ended) => {
        if (!ended) this.playing = false
      },
      onWaiting: () => {
        this.loading = true
      },
      onLoadedMetadata: (element) => {
        this.duration = Number.isFinite(element.duration) ? element.duration : 0
        this.position = this.current?.startSeconds ?? 0
      },
      onEnded: () => this.finishTrack(),
      onTimeUpdate: (element) => {
        this.position = element.currentTime
        this.duration = Number.isFinite(element.duration) ? element.duration : this.duration
        const track = this.current
        if (track?.endSeconds !== undefined && element.currentTime >= track.endSeconds) {
          this.finishTrack()
        }
      },
      onError: () => {
        // An emptied src on stop must not read as a failure.
        if (this.#sourceUrl === null) return
        if (this.#sourceIsLocal) {
          this.loading = false
          this.playing = false
          this.error = "Saved audio could not open — download it again"
          return
        }
        // The local lookup is already in progress and owns the message.
        if (this.#localAttempted) return
        void this.tryLocalSource()
      },
    })
    void this.loadTimings(this.reciterId)
  }

  active = $derived(this.index >= 0 && this.tracks.length > 0)
  current = $derived(this.tracks[this.index] ?? null)
  reciter = $derived(reciterById(this.reciterId))
  progress = $derived(clipProgress(this.current, this.position, this.duration))
  elapsed = $derived(clipElapsed(this.current, this.position))
  playDuration = $derived(clipDuration(this.current, this.duration))

  /** Start a playlist from its first ayah, replacing whatever played. */
  play(tracks: AudioTrack[], source: AudioSource, autoplay = true): void {
    if (tracks.length === 0) return
    if (!autoplay) this.#media.pause()
    this.tracks = tracks
    this.source = source
    this.error = null
    this.index = 0
    this.position = tracks[0]?.startSeconds ?? 0
    this.duration = 0
    this.playing = false
    this.loading = false
    this.#finishedIndex = -1
    this.load(autoplay)
  }

  toggle(): void {
    if (!this.active) return
    if (this.playing) {
      this.#media.pause()
      return
    }
    if (this.#finishedIndex === this.index) {
      this.load(true)
      return
    }
    this.resume()
  }

  next(): void {
    this.step(1)
  }

  prev(): void {
    this.step(-1)
  }

  /** Switch reciters: the current ayah restarts, the playlist position stays. */
  setReciter(id: string): void {
    if (
      this.source?.kind === "selection" &&
      hasClippedTracks(this.tracks) &&
      !this.#timings.supports(id)
    ) {
      this.error = `Word-level playback is unavailable for ${reciterById(id).label}`
      return
    }
    this.reciterId = id
    localStorage.setItem("qm.reciter", id)
    void this.loadTimings(id)
    if (this.active) this.load(this.playing)
  }

  reloadTimings(): void {
    void this.loadTimings(this.reciterId)
  }

  private async loadTimings(id: string): Promise<void> {
    if (!this.#timings.supports(id)) {
      if (this.reciterId === id) this.timingStatus = "unavailable"
      return
    }
    this.timingStatus = "loading"
    try {
      await this.#timings.load(id)
      if (this.reciterId === id) this.timingStatus = "ready"
    } catch {
      if (this.reciterId === id) this.timingStatus = "error"
    }
  }

  stop(): void {
    this.#media.detach()
    this.revokeObjectUrl()
    this.#sourceUrl = null
    this.#sourceIsLocal = false
    this.#localAttempted = false
    this.#loadId += 1
    this.tracks = []
    this.index = -1
    this.playing = false
    this.loading = false
    this.error = null
    this.source = null
    this.#finishedIndex = -1
    this.position = 0
    this.duration = 0
  }

  private load(autoplay: boolean): void {
    const track = this.current
    if (track === null) return
    this.revokeObjectUrl()
    const source = ayahUrl(this.reciter, track.surah, track.ayah)
    this.#sourceUrl = source
    this.#sourceIsLocal = false
    this.#localAttempted = false
    this.#loadId += 1
    this.startSource(source, track, autoplay, false)
  }

  /**
   * The media request failed. If the ayah was downloaded, swap to its Cache
   * API blob so playback does not depend on the service worker having taken
   * control yet. This is the difference between "saved" and "playable" on a
   * first offline visit.
   */
  private async tryLocalSource(): Promise<void> {
    const source = this.#sourceUrl
    const track = this.current
    if (source === null || track === null || this.#localAttempted) return
    this.#localAttempted = true
    const loadId = this.#loadId
    this.loading = true
    this.error = null
    try {
      const local = await this.#localSource(source)
      if (loadId !== this.#loadId || this.current !== track || this.#sourceUrl !== source) {
        if (local !== null) this.revokeUrl(local)
        return
      }
      if (local === null) {
        this.loading = false
        this.playing = false
        this.error = "Not saved offline for this reciter"
        return
      }
      this.#objectUrl = local
      this.#sourceIsLocal = true
      this.startSource(local, track, true, true)
    } catch {
      if (loadId !== this.#loadId) return
      this.loading = false
      this.playing = false
      this.error = "Could not open saved audio — try again"
    }
  }

  private startSource(
    source: string,
    track: AudioTrack,
    autoplay: boolean,
    isLocal: boolean,
  ): void {
    this.#media.setSource(source, isLocal)
    this.position = track.startSeconds ?? 0
    this.duration = 0
    this.#media.setRate(this.playbackRate)
    this.#finishedIndex = -1
    if (track.startSeconds !== undefined && track.startSeconds > 0) {
      const element = this.#media.get()
      const seekToSelection = () => {
        if (element.src === source && this.current === track) {
          element.currentTime = track.startSeconds ?? 0
        }
      }
      if (element.readyState >= 1) seekToSelection()
      else element.addEventListener("loadedmetadata", seekToSelection, { once: true })
    }
    if (autoplay) {
      this.loading = true
      const loadId = this.#loadId
      void this.#media.play().catch(() => {
        // A newer load can replace this source before the promise settles.
        if (this.#loadId !== loadId || this.#sourceUrl !== source) return
        this.loading = false
        this.playing = false
        this.error = isLocal
          ? "Saved offline — tap Play to start"
          : "Playback could not start — tap Play to retry"
      })
    }
  }

  private revokeObjectUrl(): void {
    if (this.#objectUrl === null) return
    this.revokeUrl(this.#objectUrl)
    this.#objectUrl = null
  }

  private revokeUrl(url: string): void {
    if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(url)
  }

  private resume(): void {
    // A retry is also a chance to find audio downloaded after the first
    // attempt failed, so reload a failed network source and look in the
    // offline cache again.
    if (!this.#sourceIsLocal) {
      this.#localAttempted = false
      if (this.#media.error) {
        this.load(true)
        return
      }
    }
    const source = this.#sourceUrl
    const loadId = this.#loadId
    this.loading = true
    void this.#media.play().catch(() => {
      if (this.#loadId !== loadId || this.#sourceUrl !== source) return
      this.loading = false
      this.playing = false
      this.error = "Playback could not start — tap Play to retry"
    })
  }

  private step(delta: number): void {
    const target = stepIndex(this.index, delta, this.tracks.length)
    if (target === null) return
    this.index = target
    this.load(true)
  }

  private finishTrack(): void {
    if (this.index < 0 || this.#finishedIndex === this.index) return
    this.#finishedIndex = this.index
    const action = finishAction(
      this.index,
      this.tracks.length,
      this.repeatMode,
      this.current?.endSeconds,
      this.duration,
    )
    if (action === null) return
    if (action.kind === "load") {
      this.index = action.index
      this.load(true)
      return
    }
    this.#media.pause()
    this.playing = false
    this.loading = false
    this.position = action.position
  }

  setPlaybackRate(rate: number): void {
    if (!Number.isFinite(rate) || rate < 0.5 || rate > 2) return
    this.playbackRate = rate
    this.#media.setRate(rate)
  }

  setRepeatMode(mode: RepeatMode): void {
    this.repeatMode = mode
  }

  seekFraction(fraction: number): void {
    const window = seekWindow(this.current, this.duration)
    if (window === null || !Number.isFinite(fraction)) return
    const start = window.start
    this.seekTo(start + Math.max(0, Math.min(1, fraction)) * (window.end - start))
  }

  seekBy(seconds: number): void {
    if (Number.isFinite(seconds)) this.seekTo(this.position + seconds)
  }

  private seekTo(seconds: number): void {
    const target = seekTarget(this.current, this.duration, seconds)
    if (target === null || !this.#media.seek(target)) return
    this.position = target
  }

  /** Lock-screen metadata and controls when the platform offers them. */
  private announce(): void {
    announceTrack(this.current, this.reciter.label, {
      play: () => this.resume(),
      pause: () => this.#media.pause(),
      previous: () => this.step(-1),
      next: () => this.step(1),
    })
  }
}
