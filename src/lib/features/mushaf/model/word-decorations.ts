/**
 * Pure predicates behind the painted word classes on a mushaf sheet.
 *
 * The sheet component supplies the refs (they need the word ledger and live
 * selection state); deciding which edge of a run a word sits on is just data.
 */
import type { VerseKey } from "../../../domain/schemas"
import type { WordRangeBookmark } from "../data/bookmark-repository"
import { compareWordRefs, type SelectionRun, type WordRef } from "./selection.svelte"

/** The verse-end medallion: the last printed slot of an ayah. */
export function isAyahEnd(end: boolean | undefined): boolean {
  return end === true
}

/** Whether a slot lies in any saved word range. */
export function refInRanges(ref: WordRef | null, ranges: readonly WordRangeBookmark[]): boolean {
  if (ref === null) return false
  return ranges.some(
    (range) => compareWordRefs(ref, range.start) >= 0 && compareWordRefs(ref, range.end) <= 0,
  )
}

/** Whether a saved verse key contains this slot. */
export function refInVerse(ref: WordRef | null, key: VerseKey): boolean {
  return ref !== null && `${ref.surah}:${ref.ayah}` === key
}

/** The first pending tap is marked until the second tap completes the run. */
export function isPendingRef(ref: WordRef | null, pending: WordRef | null): boolean {
  return ref !== null && pending !== null && compareWordRefs(ref, pending) === 0
}

/** First item of a consecutive marked run on one printed line. */
export function startsRun<T>(
  items: readonly T[],
  index: number,
  marked: (item: T) => boolean,
): boolean {
  const item = items[index]
  if (!item || !marked(item)) return false
  const previous = items[index - 1]
  return previous === undefined || !marked(previous)
}

/** Last item of a consecutive marked run on one printed line. */
export function endsRun<T>(
  items: readonly T[],
  index: number,
  marked: (item: T) => boolean,
): boolean {
  const item = items[index]
  if (!item || !marked(item)) return false
  const next = items[index + 1]
  return next === undefined || !marked(next)
}

/** The stroke reaches this page from an earlier one. */
export function strokeContinuedBefore(ref: WordRef | null, run: SelectionRun | null): boolean {
  return ref !== null && run !== null && compareWordRefs(run.start, ref) < 0
}

/** The stroke carries on past this page. */
export function strokeContinuedAfter(ref: WordRef | null, run: SelectionRun | null): boolean {
  return ref !== null && run !== null && compareWordRefs(ref, run.end) < 0
}
