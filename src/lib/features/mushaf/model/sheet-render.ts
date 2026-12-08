/**
 * One render session for a sheet: font load, line settling, and overlays.
 *
 * Every scheduled callback carries the session's generation, so a retry from
 * a page that has already been replaced can never paint into a new sheet.
 */

import { updateMemorisationLayer } from "../../memorisation/model/memorisation-overlays"
import type { PageFontRegistry } from "../data/page-fonts"
import { resetSettledLines, settleLines } from "./settle"
import { updateBookmarkLayer } from "./sheet-overlays"

export interface SheetRenderDeps {
  /** Getters: the DOM elements are bound after the first render. */
  box: () => HTMLElement | null
  bookmarkLayer: () => HTMLElement | null
  memorisationLayer: () => HTMLElement | null
  page: number
  fonts: Pick<PageFontRegistry, "ensure" | "isReady">
  centreBelow: number
  /** The reader's current inter-word gap, read at settle time. */
  wordGapEm: () => number
  onBusy: () => void
  /** The face is usable, or has failed and fallback glyphs are being shown. */
  onFontSettled: () => void
  onReady: () => void
}

export class SheetRenderSession {
  private generation = 0
  private settleFrame: number | null = null
  private settleTimer: ReturnType<typeof setTimeout> | null = null
  private overlayFrame: number | null = null

  constructor(private readonly deps: SheetRenderDeps) {}

  /** Begin a fresh session, abandoning anything scheduled by the previous one. */
  start(): void {
    this.stop()
    const generation = this.generation
    this.deps.onBusy()
    void this.deps.fonts.ensure(this.deps.page).then(
      () => {
        if (!this.active(generation)) return
        this.deps.onFontSettled()
        this.settle(16, true, generation)
      },
      () => {
        // A missing font shows glyph codes rather than a blank page. The line
        // settles still need running so those fallback glyphs are justified and
        // the bookmark layer is initialized.
        if (!this.active(generation)) return
        this.deps.onFontSettled()
        this.settle(8, true, generation, true)
      },
    )
  }

  /** Re-derive the line geometry after a resize; the cached ratios survive. */
  resettle(): void {
    const generation = this.generation
    if (!this.active(generation)) return
    this.deps.onBusy()
    this.settle(6, false, generation)
  }

  /**
   * Re-derive the line geometry after a typography change. The sheet is
   * already painted, so it stays visible while the lines are re-settled.
   */
  relayout(): void {
    const generation = this.generation
    if (!this.active(generation)) return
    this.settle(4, false, generation)
  }

  refreshOverlays(): void {
    this.scheduleOverlay(() => {
      const el = this.deps.box()
      if (el) this.paintOverlays(el)
    })
  }

  /** Cancel every pending callback and invalidate this session. */
  stop(): void {
    this.generation++
    if (this.settleFrame !== null) cancelAnimationFrame(this.settleFrame)
    if (this.settleTimer !== null) clearTimeout(this.settleTimer)
    if (this.overlayFrame !== null) cancelAnimationFrame(this.overlayFrame)
    this.settleFrame = null
    this.settleTimer = null
    this.overlayFrame = null
  }

  private active(generation: number): boolean {
    return generation === this.generation
  }

  private settle(
    attempts: number,
    fresh: boolean,
    generation: number,
    allowFallback = false,
  ): void {
    const el = this.deps.box()
    if (!el || !this.active(generation)) return

    // Measuring before the face is usable caches fallback-glyph widths for
    // good, so reschedule instead of settling against tofu. A font that has
    // actually failed is different: those fallback glyphs are all we have.
    if (!allowFallback && !this.deps.fonts.isReady(this.deps.page)) {
      if (attempts <= 0) {
        this.deps.onReady()
        return
      }
      this.retry(() => this.settle(attempts - 1, fresh, generation), generation)
      return
    }

    if (fresh) resetSettledLines(el)
    const settled = settleLines(el, {
      centreBelow: this.deps.centreBelow,
      wordGapEm: this.deps.wordGapEm(),
    })
    if (settled || attempts <= 0) {
      this.paintOverlays(el)
      this.deps.onReady()
      return
    }
    // A just-mounted sheet has no layout on its first frame: try again.
    this.retry(() => this.settle(attempts - 1, fresh, generation, allowFallback), generation)
  }

  /** Repaint the sheet's decoration layers; both follow the settled lines. */
  private paintOverlays(el: HTMLElement): void {
    updateBookmarkLayer(el, this.deps.bookmarkLayer())
    updateMemorisationLayer(el, this.deps.memorisationLayer())
  }

  private retry(run: () => void, generation: number): void {
    this.cancelSettle()
    this.settleFrame = requestAnimationFrame(() => {
      this.settleFrame = null
      if (!this.active(generation)) return
      this.settleTimer = setTimeout(() => {
        this.settleTimer = null
        if (this.active(generation)) run()
      }, 24)
    })
  }

  private scheduleOverlay(run: () => void): void {
    const generation = this.generation
    if (this.overlayFrame !== null) cancelAnimationFrame(this.overlayFrame)
    this.overlayFrame = requestAnimationFrame(() => {
      this.overlayFrame = null
      if (this.active(generation)) run()
    })
  }

  private cancelSettle(): void {
    if (this.settleFrame !== null) cancelAnimationFrame(this.settleFrame)
    if (this.settleTimer !== null) clearTimeout(this.settleTimer)
    this.settleFrame = null
    this.settleTimer = null
  }
}
