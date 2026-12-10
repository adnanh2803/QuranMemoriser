/**
 * Settling a sheet's lines against the measure.
 *
 * The QCF v1 type scale (fit.body = 19.76 ems) is the printed measure, so the
 * sheet's one type size draws every line at the width it was printed at; every
 * line outside the opening and the last folios then justifies by spreading the
 * leftover space between the words, exactly as the user reads the mushaf. Two
 * ends are settled at runtime: a handful of lines drawn wider than the measure
 * shrink a hair, and the opening (1-2) and last (600-604) folios keep their
 * printed centred setting, so their short surahs keep their own word gaps.
 *
 * Widths are measured in ems, so a re-settle survives a type-size change and
 * a reader-chosen word gap can be added without re-reading the DOM.
 *
 * Adapted from the proven layout logic of Quran-On-Web (MIT licence).
 */
/** The inline font-size written to a line drawn wider than the measure. */
export function shrinkPercent(width: number, avail: number): string {
  return `${((avail / width) * 99.5).toFixed(3)}%`
}

/** Whether a line of the opening or last folios can be centred. */
export function shouldCentreLine(input: {
  width: number
  avail: number
  centreBelow: number
}): boolean {
  const { width, avail, centreBelow } = input
  return width < avail * centreBelow
}

/** Clear measurements from an earlier font pass before measuring a fresh face. */
export function resetSettledLines(box: HTMLElement): void {
  for (const line of box.querySelectorAll<HTMLElement>(".m-line")) {
    delete line.dataset.natEm
    delete line.dataset.natGap
    line.classList.remove("m-short")
    line.style.fontSize = ""
    line.style.height = ""
    line.style.lineHeight = ""
  }
}

/**
 * A line's natural width in ems: the printed words plus the reader's gap
 * between each pair. One-word lines have no gap.
 */
export function naturalWidthEm(advancesEm: readonly number[], gapEm: number): number {
  if (advancesEm.length === 0) return 0
  const words = advancesEm.reduce((sum, advance) => sum + advance, 0)
  return words + Math.max(0, gapEm) * (advancesEm.length - 1)
}

export interface LineMetricsInput {
  /** The line's unshrunk width, in ems. */
  naturalEm: number
  /** The measure, in ems. */
  availEm: number
  centreBelow: number
}

export interface LineMetrics {
  /** Inline font-size percentage when the line overflows, else null. */
  shrink: string | null
  /** Whether a short opening-folio line should centre. */
  centre: boolean
}

/** One line's decision: shrink to the measure, centre, or justify. */
export function lineMetrics(input: LineMetricsInput): LineMetrics {
  const { naturalEm, availEm, centreBelow } = input
  if (naturalEm > availEm) {
    return { shrink: shrinkPercent(naturalEm, availEm), centre: false }
  }
  return {
    shrink: null,
    centre: shouldCentreLine({ width: naturalEm, avail: availEm, centreBelow }),
  }
}

/** Read one line's natural width in ems, cached per word gap. */
function naturalWidthEmOf(line: HTMLElement, scale: number, gapEm: number): number {
  const kept = Number.parseFloat(line.dataset.natEm ?? "")
  if (kept > 0 && line.dataset.natGap === String(gapEm)) return kept

  // Measure against the line's own size: a line already shrunk by an earlier
  // pass reports smaller boxes, and dividing by that size recovers the ems.
  const lineSize = Number.parseFloat(getComputedStyle(line).fontSize)
  if (!(lineSize > 0)) return 0
  const advances: number[] = []
  for (const word of line.children) {
    advances.push(word.getBoundingClientRect().width / scale / lineSize)
  }
  const natural = naturalWidthEm(advances, gapEm)
  if (natural > 0) {
    line.dataset.natEm = String(natural)
    line.dataset.natGap = String(gapEm)
  }
  return natural
}

export interface SettleOptions {
  centreBelow: number
  /** Extra space between words, in em; part of each line's natural width. */
  wordGapEm?: number
}

/**
 * One read pass over the sheet's ayah lines, then the writes. Returns false
 * when the page's font has not painted yet (a line measures as nothing), so
 * the caller retries instead of locking in a bogus layout.
 */
export function settleLines(box: HTMLElement, options: SettleOptions): boolean {
  const lines = box.querySelectorAll<HTMLElement>(".m-ayah")
  if (lines.length === 0) return true

  const firstLine = lines[0]
  if (!firstLine) return false
  const lineStyle = getComputedStyle(firstLine)
  const linePadX =
    (Number.parseFloat(lineStyle.paddingInlineStart) || 0) +
    (Number.parseFloat(lineStyle.paddingInlineEnd) || 0)
  const avail = box.clientWidth - linePadX
  if (avail < 10) return false

  // The sheet's own size and line box, not a line's: a shrunk line carries an
  // inline height from the previous pass, which would otherwise lock the whole
  // grid to the old ratio after a typography change.
  const baseSize = Number.parseFloat(getComputedStyle(box).fontSize)
  const lineHeight = Number.parseFloat(getComputedStyle(box).lineHeight)
  if (!(baseSize > 0) || !(lineHeight > 0)) return false
  const availEm = avail / baseSize

  // getBoundingClientRect reports visual pixels; undo any page scale so the
  // ems are the ones the type scale is written in.
  const magnify = box.offsetWidth > 0 ? box.getBoundingClientRect().width / box.offsetWidth : 1
  const scale = magnify > 0 ? magnify : 1

  // Vertical settings move nothing sideways and can be cleared up front.
  for (const line of lines) {
    line.style.height = ""
    line.style.lineHeight = ""
  }

  const gapEm = Math.max(0, options.wordGapEm ?? 0)

  const naturals: number[] = []
  for (const line of lines) {
    const natural = naturalWidthEmOf(line, scale, gapEm)
    if (natural <= 0) return false
    naturals.push(natural)
  }

  lines.forEach((line, index) => {
    const natural = naturals[index]
    if (natural === undefined) return
    const metrics = lineMetrics({
      naturalEm: natural,
      availEm,
      centreBelow: options.centreBelow,
    })

    if (metrics.shrink !== null) {
      // A hair under, so rounding cannot put it back over the edge.
      line.style.fontSize = metrics.shrink
      line.style.height = `${lineHeight}px`
      line.style.lineHeight = `${lineHeight}px`
      line.classList.remove("m-short")
      return
    }

    line.style.fontSize = ""
    line.classList.toggle("m-short", metrics.centre)
  })

  return true
}
