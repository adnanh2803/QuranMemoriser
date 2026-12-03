/**
 * Coverage of the memorisation marks over the mushaf's printed words.
 *
 * A verse's printed slots come from the shipped word index; the verse-end
 * medallion is a slot but not a word, so a verse holds one word fewer than its
 * slot count. Marks are turned into global word ordinals and merged into a
 * union before they are measured, so an overlapping mark never counts twice and
 * a percentage is always words learned over words printed.
 */
import { type SurahSummary, type VerseKey, verseKey, type WordRef } from "../../../domain/schemas"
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
}

/** A run of global word ordinals, both ends inclusive. */
interface WordInterval {
  start: number
  end: number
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

/** The union of the marks as word-ordinal intervals, in ascending order. */
function markIntervals(
  marks: readonly MemorisationMark[],
  ordinalOf: (ref: WordRef) => number | null,
): WordInterval[] {
  const intervals: WordInterval[] = []
  for (const mark of marks) {
    const start = ordinalOf(mark.start)
    const end = ordinalOf(mark.end)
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
function coveredWords(union: readonly WordInterval[], from: number, to: number): number {
  let covered = 0
  for (const interval of union) {
    if (interval.end < from) continue
    if (interval.start > to) break
    covered += Math.min(interval.end, to) - Math.max(interval.start, from) + 1
  }
  return covered
}

/**
 * What the saved marks cover, as a whole and surah by surah.
 *
 * `wordsPerVerse` is `verseWordCounts` for the same surahs: one entry per verse
 * in mushaf order. Ordinals are zero-based positions across every printed word,
 * so a mark ending on a verse-end medallion stops at that verse's last word.
 */
export function computeCoverage(
  surahs: readonly SurahSummary[],
  wordsPerVerse: readonly number[],
  marks: readonly MemorisationMark[],
): CoverageReport {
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

  const ordinalOf = (ref: WordRef): number | null => {
    const summary = surahs[ref.surah - 1]
    const first = verseStart[ref.surah - 1]
    if (summary === undefined || first === undefined || summary.surah !== ref.surah) return null
    const verse = first + ref.ayah - 1
    const count = Math.max(0, wordsPerVerse[verse] ?? 0)
    const base = wordsBefore[verse]
    if (count === 0 || base === undefined) return null
    return base + Math.min(Math.max(ref.word, 1), count) - 1
  }

  const union = markIntervals(marks, ordinalOf)
  const bySurah = new Map<number, Coverage>()
  let memorisedAll = 0
  let wordsAll = 0
  for (const [index, summary] of surahs.entries()) {
    const first = verseStart[index] ?? 0
    const last = first + summary.verseCount - 1
    let total = 0
    for (let verse = first; verse <= last; verse += 1) {
      total += Math.max(0, wordsPerVerse[verse] ?? 0)
    }
    if (total === 0) continue
    const from = wordsBefore[first] ?? 0
    const memorised = coveredWords(union, from, from + total - 1)
    bySurah.set(summary.surah, coverageOf(memorised, total))
    memorisedAll += memorised
    wordsAll += total
  }
  return { overall: coverageOf(memorisedAll, wordsAll), bySurah }
}
