/**
 * The hidden media element and its event wiring. The player owns playlist
 * state; this class only owns the element, its source, and low-level controls.
 */
export interface PlayerElementEvents {
  onPlaying(): void
  onPause(ended: boolean): void
  onWaiting(): void
  onLoadedMetadata(element: HTMLAudioElement): void
  onEnded(): void
  onTimeUpdate(element: HTMLAudioElement): void
  onError(): void
}

export class PlayerElement {
  #element: HTMLAudioElement | null = null

  constructor(
    private readonly create: () => HTMLAudioElement,
    private readonly events: PlayerElementEvents,
  ) {}

  get current(): HTMLAudioElement | null {
    return this.#element
  }

  get error(): MediaError | null {
    return this.#element?.error ?? null
  }

  get readyState(): number {
    return this.#element?.readyState ?? 0
  }

  /** Create the element on first use and wire its events exactly once. */
  get(): HTMLAudioElement {
    if (this.#element !== null) return this.#element
    const element = this.create()
    element.preload = "auto"
    element.crossOrigin = "anonymous"
    element.addEventListener("playing", () => this.events.onPlaying())
    element.addEventListener("pause", () => this.events.onPause(element.ended))
    element.addEventListener("waiting", () => this.events.onWaiting())
    element.addEventListener("loadedmetadata", () => this.events.onLoadedMetadata(element))
    element.addEventListener("ended", () => this.events.onEnded())
    element.addEventListener("timeupdate", () => this.events.onTimeUpdate(element))
    element.addEventListener("error", () => this.events.onError())
    this.#element = element
    return element
  }

  setRate(rate: number): void {
    if (this.#element !== null) this.#element.playbackRate = rate
  }

  setSource(source: string, isLocal: boolean): void {
    const element = this.get()
    // Blob URLs are same-origin, so CORS headers are unnecessary for them.
    // Keeping the attribute off is friendlier to older iOS media elements.
    element.crossOrigin = isLocal ? null : "anonymous"
    element.src = source
    if (isLocal) element.load()
  }

  play(): Promise<void> {
    return this.get().play()
  }

  pause(): void {
    this.#element?.pause()
  }

  detach(): void {
    if (this.#element === null) return
    this.#element.pause()
    this.#element.removeAttribute("src")
  }

  seek(seconds: number): boolean {
    const element = this.#element
    if (element === null) return false
    try {
      element.currentTime = seconds
      return true
    } catch {
      // Seeking is unavailable until the browser has audio metadata.
      return false
    }
  }
}
