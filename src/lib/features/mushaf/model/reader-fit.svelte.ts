/**
 * Page-fit state for the reader: the measured stage, the reader's typography,
 * and the sheet's geometry, joined into the numbers the sheet consumes.
 *
 * The values are runes, so a resize or a typography change re-derives them and
 * the sheet follows. Nothing here touches the DOM — the caller owns the
 * observer and hands in the measured size.
 */
import type { MushafMeta, PageChunk } from "../../../domain/schemas"
import { centreBelowForPage, DEFAULT_LINE_RATIO, fitStateFor } from "./page-fit"
import type { SheetTypography } from "./typography"

export interface FitSources {
  /** Measured stage width in px; zero before the first observation. */
  width: () => number
  /** Measured stage height in px; zero before the first observation. */
  height: () => number
  meta: () => MushafMeta | null
  /** The visible page's chunk, or null while it loads. */
  chunk: () => PageChunk | null
  page: () => number
  typography: () => SheetTypography
}

export interface ReaderFit {
  fitBody: number
  centreBelow: number
  lineRatio: number
  /** Measured page type size; null until the stage has been measured. */
  fontSize: number | null
  decalScale: number
}

export function createReaderFit(sources: FitSources): ReaderFit {
  const fitBody = $derived(sources.meta()?.fit.body ?? 19.76)
  const centreBelow = $derived(
    centreBelowForPage(sources.page(), sources.meta()?.fit.centreBelow ?? 0.55),
  )
  const fitState = $derived.by(() => {
    const width = sources.width()
    const height = sources.height()
    if (width <= 0 || height <= 0) return null
    const typography = sources.typography()
    return fitStateFor(
      {
        width,
        height,
        fitBody,
        lineRatioPreference: typography.lineRatio,
        wordGapEm: typography.wordGapEm,
      },
      sources.chunk()?.lines ?? [],
    )
  })
  const lineRatio = $derived(fitState?.lineRatio ?? DEFAULT_LINE_RATIO)
  const fontSize = $derived(fitState?.fontSize ?? null)
  const decalScale = $derived(fitState?.decalScale ?? 1)
  // The numbers are read through getters: a returned plain object would capture
  // them once, and a resize or a typography change would never reach the sheet.
  return {
    get fitBody() {
      return fitBody
    },
    get centreBelow() {
      return centreBelow
    },
    get lineRatio() {
      return lineRatio
    },
    get fontSize() {
      return fontSize
    },
    get decalScale() {
      return decalScale
    },
  }
}
