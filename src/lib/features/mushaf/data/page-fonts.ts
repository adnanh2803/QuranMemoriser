/**
 * Registry for the KFGQPC QCF v1 page fonts.
 *
 * Each mushaf page has its own font: every glyph is a whole word drawn exactly
 * as it is printed on that page, so a page's glyph codes only render in its own
 * font. Faces are registered with the FontFace API as the reader reaches them
 * and evicted LRU-style afterwards — 604 `@font-face` rules would make the
 * browser carry type for the whole mushaf at all times.
 *
 * The build names every font with a hash of its own bytes and lists the names
 * in `fonts/pages/index.json`. That is what lets a new deploy reach a reader:
 * with one fixed URL per page, iOS/macOS WebKit and the service worker could
 * keep serving a font from before a glyph fix forever.
 *
 * Registration fetches nothing; the download happens when the face is loaded,
 * bounded to a few at a time so fast scrolling cannot flood the connection.
 */
import pLimit from "p-limit"

import { pageFontManifestSchema } from "../../../domain/schemas"

/** Faces kept beyond the ones the open window needs (surah warmings included). */
const MAX_FACES = 24
/** Parallel font downloads; a page font is ~27 KB, so three is plenty. */
const FETCH_CONCURRENCY = 3

interface FaceEntry {
  face: FontFace
  /** Resolves with the family name once the face is usable. */
  promise: Promise<string> | null
  started: boolean
}

export class PageFontRegistry {
  private readonly faces = new Map<string, FaceEntry>()
  /** Families, least recently used first. */
  private order: string[] = []
  private readonly pinned = new Set<string>()
  private readonly limit = pLimit(FETCH_CONCURRENCY)
  /** Page number -> content-hashed font file, from the build's manifest. */
  private readonly files = new Map<number, string>()
  private filesPromise: Promise<Map<number, string>> | null = null

  /** The font-family name for a page's own face. */
  familyFor(page: number): string {
    return `QCF-P${String(page).padStart(3, "0")}`
  }

  urlFor(page: number): string {
    const file = this.files.get(page) ?? `QCF_P${String(page).padStart(3, "0")}.woff2`
    return `${import.meta.env.BASE_URL}fonts/pages/${file}`
  }

  /** Load the page fonts' file names once; a failure is retried next time. */
  private fontFiles(): Promise<Map<number, string>> {
    this.filesPromise ??= fetch(`${import.meta.env.BASE_URL}fonts/pages/index.json`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status} for page font names`)
        return response.json()
      })
      .then((json: unknown) => {
        for (const [page, file] of Object.entries(pageFontManifestSchema.parse(json))) {
          this.files.set(Number(page), file)
        }
        return this.files
      })
      .catch((error: unknown) => {
        this.filesPromise = null
        throw error
      })
    return this.filesPromise
  }

  /** Register the face (fetches nothing). */
  private register(page: number): FaceEntry {
    const family = this.familyFor(page)
    const existing = this.faces.get(family)
    if (existing) return existing

    const face = new FontFace(family, `url(${this.urlFor(page)})`)
    document.fonts.add(face)
    const entry: FaceEntry = { face, promise: null, started: false }
    this.faces.set(family, entry)
    return entry
  }

  /**
   * Make sure a page's face is registered and loaded; resolves with its family
   * name once text set in that family will render with the right glyphs.
   */
  async ensure(page: number): Promise<string> {
    await this.fontFiles()
    const family = this.familyFor(page)
    const entry = this.register(page)
    if (!entry.started) {
      entry.started = true
      entry.promise = this.limit(() => entry.face.load())
        .then(() => family)
        .catch((error: unknown) => {
          // A transient offline failure must not poison every later page turn.
          this.discard(family)
          throw error
        })
    }
    this.touch(family)
    this.evict()
    return entry.promise ?? Promise.resolve(family)
  }

  /** Whether the page's registered face is loaded and usable for layout. */
  isReady(page: number): boolean {
    const family = this.familyFor(page)
    const entry = this.faces.get(family)
    return (
      entry !== undefined &&
      entry.face.status === "loaded" &&
      document.fonts.check(`16px "${family}"`)
    )
  }

  /** Fire-and-forget load of a neighbouring page's face. */
  warm(page: number): void {
    void this.ensure(page).catch(() => {})
  }

  /** A face kept for as long as the reader runs (basmalah band, headers). */
  pin(family: string): void {
    this.pinned.add(family)
  }

  private touch(family: string): void {
    const at = this.order.indexOf(family)
    if (at >= 0) this.order.splice(at, 1)
    this.order.push(family)
  }

  private drop(family: string): void {
    const entry = this.faces.get(family)
    if (!entry) return
    const at = this.order.indexOf(family)
    if (at >= 0) this.order.splice(at, 1)
    this.faces.delete(family)
    document.fonts.delete(entry.face)
  }

  /** Forget a failed face so the next request registers and loads it again. */
  private discard(family: string): void {
    const entry = this.faces.get(family)
    if (!entry) return
    const at = this.order.indexOf(family)
    if (at >= 0) this.order.splice(at, 1)
    this.faces.delete(family)
    if (entry.face.status !== "loaded") document.fonts.delete(entry.face)
  }

  private evict(): void {
    // A face still loading is in use by a sheet; evicting it strands that
    // sheet with a removed FontFace and no usable fallback.
    const spare = this.order.filter((family) => {
      const entry = this.faces.get(family)
      return entry !== undefined && !this.pinned.has(family) && entry.face.status === "loaded"
    })
    while (spare.length > MAX_FACES) {
      const family = spare.shift()
      if (family === undefined) break
      this.drop(family)
    }
  }
}

/**
 * Static typefaces: the basmalah band's face, calligraphic surah name glyphs,
 * and the continuous Hafs face used in lists.
 */
export function registerStaticFonts(): void {
  const base = import.meta.env.BASE_URL
  document.fonts.add(new FontFace("QCF-BSML", `url(${base}fonts/QCF_BSML.woff2)`))
  document.fonts.add(new FontFace("SuraNames", `url(${base}fonts/sura-names.woff2)`))
  // The continuous Uthmanic Hafs face behind the ayah list and search results.
  document.fonts.add(new FontFace("UthmanicHafs", `url(${base}fonts/uthmanic-hafs.woff2)`))
  void document.fonts.load('1em "QCF-BSML"').catch(() => {})
  void document.fonts.load('1em "SuraNames"').catch(() => {})
  void document.fonts.load('1em "UthmanicHafs"').catch(() => {})
}
