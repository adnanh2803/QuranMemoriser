/**
 * Coverage of the memorisation marks over the mushaf's printed words.
 *
 * A verse's printed slots come from the shipped word index; the verse-end
 * medallion is a slot but not a word, so a verse holds one word fewer than its
 * slot count. Marks are turned into global word ordinals and merged into a
 * union before they are measured, so an overlapping mark never counts twice and
 * a percentage is always words learned over words printed.
 *
 * The word grid and the merged union are exported: the daily plan asks the same
 * questions about the same ordinals (is this verse fully learned, where does it
 * stop), and two ways of counting words would drift apart.
 */
import {
  type AyahMeta,
  type SurahSummary,
  type VerseKey,
  verseKey,
  type WordRef,
} from "../../../domain/schemas"
import type { MemorisationMark } from "../data/memorisation-repository"

/** Learned words against the printed words of the surahs they sit in. */
export interface Coverage {
  /** Printed words inside a saved mark. */
  memorised: number
  /** Printed words the measured surahs hold. */
  total: number
  /** memorised / total; zero when there is nothing to cover. */
  ratio: number
}

export interface CoverageReport {
  overall: Coverage
  /** By surah number; a surah with no resolved words is absent. */
  bySurah: ReadonlyMap<number, Coverage>
  /** By page, juz and hizb number, for the navigation list. */
  byPage: ReadonlyMap<number, Coverage>
  byJuz: ReadonlyMap<number, Coverage>
  byHizb: ReadonlyMap<number, Coverage>
}

/** A run of global word ordinals, both ends inclusive. */
export interface WordInterval {
  start: number
  end: number
}

/** Where every printed word sits, in mushaf order. */
export interface WordGrid {
  /** Index of each surah's first verse, by surah number minus one. */
  verseStart: number[]
  /** Global ordinal of each verse's first word, by verse index. */
  wordsBefore: number[]
  /** Printed words of each verse, by verse index. */
  wordsPerVerse: readonly number[]
  /** Printed words in the whole measured Qur'an. */
  total: number
}

function coverageOf(memorised: number, total: number): Coverage {
  return { memorised, total, ratio: total > 0 ? memorised / total : 0 }
}

/** Whole-percent learned, or undefined when there is nothing to measure. */
export function coveragePercent(coverage: Coverage | undefined): number | undefined {
  if (!coverage || coverage.total === 0) return undefined
  return Math.round(coverage.ratio * 100)
}

/**
 * The percentage a navigation row reads: "<1%" while a stretch has learned
 * words but not a whole percent of them yet, so a little progress still shows
 * on a long juz; undefined when nothing there is learned or measured.
 */
export function coverageLabel(coverage: Coverage | undefined): string | undefined {
  if (!coverage || coverage.total === 0 || coverage.memorised === 0) return undefined
  const percent = Math.round(coverage.ratio * 100)
  return percent === 0 ? "<1%" : `${percent}%`
}

/**
 * Printed words per verse, in mushaf order. `slots` is the word ledger's verse
 * slot total, which includes the end medallion; verses it cannot resolve count
 * as no words.
 */
export function verseWordCounts(
  surahs: readonly SurahSummary[],
  slots: (key: VerseKey) => number | undefined,
): number[] {
  const counts: number[] = []
  for (const summary of surahs) {
    for (let ayah = 1; ayah <= summary.verseCount; ayah += 1) {
      const total = slots(verseKey(summary.surah, ayah)) ?? 0
      counts.push(Math.max(0, total - 1))
    }
  }
  return counts
}

/** Lay the verses out in word ordinal space. */
export function wordGrid(
  surahs: readonly SurahSummary[],
  wordsPerVerse: readonly number[],
): WordGrid {
  const verseStart: number[] = []
  const wordsBefore: number[] = []
  let verseIndex = 0
  let wordIndex = 0
  for (const summary of surahs) {
    verseStart.push(verseIndex)
    for (let ayah = 0; ayah < summary.verseCount; ayah += 1) {
      wordsBefore.push(wordIndex)
      wordIndex += Math.max(0, wordsPerVerse[verseIndex] ?? 0)
      verseIndex += 1
    }
  }
  return { verseStart, wordsBefore, wordsPerVerse, total: wordIndex }
}

/**
 * The ordinal a printed slot sits at, or null when it cannot be placed.
 * Words past the verse's last word clamp to it, so a run ending on the
 * medallion covers the whole verse.
 */
export function ordinalOf(
  grid: WordGrid,
  surahs: readonly SurahSummary[],
  ref: WordRef,
): number | null {
  const summary = surahs[ref.surah - 1]
  const first = grid.verseStart[ref.surah - 1]
  if (summary === undefined || first === undefined || summary.surah !== ref.surah) return null
  const verse = first + ref.ayah - 1
  const count = Math.max(0, grid.wordsPerVerse[verse] ?? 0)
  const base = grid.wordsBefore[verse]
  if (count === 0 || base === undefined) return null
  return base + Math.min(Math.max(ref.word, 1), count) - 1
}

/** The union of the marks as word ordinals, in ascending order. */
export function wordUnion(
  grid: WordGrid,
  surahs: readonly SurahSummary[],
  marks: readonly MemorisationMark[],
): WordInterval[] {
  const intervals: WordInterval[] = []
  for (const mark of marks) {
    const start = ordinalOf(grid, surahs, mark.start)
    const end = ordinalOf(grid, surahs, mark.end)
    if (start === null || end === null) continue
    intervals.push({ start: Math.min(start, end), end: Math.max(start, end) })
  }
  intervals.sort((a, b) => a.start - b.start || a.end - b.end)
  const union: WordInterval[] = []
  for (const interval of intervals) {
    const last = union[union.length - 1]
    // Adjacent runs merge too: they cover the same words either way.
    if (last !== undefined && interval.start <= last.end + 1) {
      last.end = Math.max(last.end, interval.end)
    } else {
      union.push({ start: interval.start, end: interval.end })
    }
  }
  return union
}

/** How many words of one span the union covers. */
export function wordsCovered(
  union: readonly WordInterval[],
  from: number,
  to: number,
): number {
  let covered = 0
  for (const interval of union) {
    if (interval.end < from) continue
    if (interval.start > to) break
    covered += Math.min(interval.end, to) - Math.max(interval.start, from) + 1
  }
  return covered
}

/** Whether every printed word of one verse sits inside the union. */
export function verseCovered(grid: WordGrid, union: readonly WordInterval[], verse: number): boolean {
  const count = Math.max(0, grid.wordsPerVerse[verse] ?? 0)
  const from = grid.wordsBefore[verse]
  if (count === 0 || from === undefined) return false
  return wordsCovered(union, from, from + count - 1) === count
}

/**
 * What the saved marks cover, as a whole, surah by surah, and in each stretch a
 * navigation list opens: a page, a juz or a hizb.
 *
 * `wordsPerVerse` is `verseWordCounts` for the same surahs: one entry per verse
 * in mushaf order, and `ayahs` is the whole surah index in that same order, so
 * a stretch's verses sit together in the grid. Ordinals are zero-based
 * positions across every printed word, so a mark ending on a verse-end medallion
 * stops at that verse's last word.
 */
export function computeCoverage(
  surahs: readonly SurahSummary[],
  wordsPerVerse: readonly number[],
  marks: readonly MemorisationMark[],
  ayahs: readonly AyahMeta[],
): CoverageReport {
  const grid = wordGrid(surahs, wordsPerVerse)
  const union = wordUnion(grid, surahs, marks)
  const bySurah = new Map<number, Coverage>()
  let memorisedAll = 0
  let wordsAll = 0
  for (const [index, summary] of surahs.entries()) {
    const first = grid.verseStart[index] ?? 0
    const last = first + summary.verseCount - 1
    let total = 0
    for (let verse = first; verse <= last; verse += 1) {
      total += Math.max(0, grid.wordsPerVerse[verse] ?? 0)
    }
    if (total === 0) continue
    const from = grid.wordsBefore[first] ?? 0
    const memorised = wordsCovered(union, from, from + total - 1)
    bySurah.set(summary.surah, coverageOf(memorised, total))
    memorisedAll += memorised
    wordsAll += total
  }
  return {
    overall: coverageOf(memorisedAll, wordsAll),
    bySurah,
    byPage: spansBy(grid, ayahs, union, (ayah) => ayah.page),
    byJuz: spansBy(grid, ayahs, union, (ayah) => ayah.juz),
    byHizb: spansBy(grid, ayahs, union, (ayah) => ayah.hizb),
  }
}

/**
 * One stretch per page, juz or hizb: a numbered stretch is a run of verses in
 * mushaf order, so its learned words are counted from its first verse's first
 * word to its last verse's last one. The index names each verse, so a stretch
 * is measured wherever the index lists its verses.
 */
function spansBy(
  grid: WordGrid,
  ayahs: readonly AyahMeta[],
  union: readonly WordInterval[],
  spanOf: (ayah: AyahMeta) => number,
): ReadonlyMap<number, Coverage> {
  const spans = new Map<number, { first: number; last: number; words: number }>()
  for (const ayah of ayahs) {
    const verse = (grid.verseStart[ayah.surah - 1] ?? 0) + ayah.ayah - 1
    const words = Math.max(0, grid.wordsPerVerse[verse] ?? 0)
    if (words === 0) continue
    const key = spanOf(ayah)
    const span = spans.get(key)
    if (span === undefined) {
      spans.set(key, { first: verse, last: verse, words })
    } else {
      span.first = Math.min(span.first, verse)
      span.last = Math.max(span.last, verse)
      span.words += words
    }
  }
  const coverage = new Map<number, Coverage>()
  for (const [key, span] of spans) {
    const from = grid.wordsBefore[span.first] ?? 0
    const to = (grid.wordsBefore[span.last] ?? 0) + (grid.wordsPerVerse[span.last] ?? 0) - 1
    coverage.set(key, coverageOf(wordsCovered(union, from, to), span.words))
  }
  return coverage
}
