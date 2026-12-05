/**
 * When a learned range wants practising again.
 *
 * A run that is still settling comes back the next day; one graded solid waits
 * a week. The schedule is not adaptive yet: the status the reader picks is the
 * whole input, which keeps it predictable and one number to change later.
 */
import { compareWordRefs, type SelectionRun } from "../../../domain/schemas"
import type { MarkStatus, MemorisationMark } from "../data/memorisation-repository"
import { daysBetween } from "./plan-dates"

/** Days between reviews, by how settled the run is. */
export const REVIEW_DAYS: Record<MarkStatus, number> = { learning: 1, solid: 7 }

/** Whether a learned run is due for practice today. */
export function isDue(mark: MemorisationMark, today: string): boolean {
  if (mark.reviewedOn === null) return true
  return daysBetween(mark.reviewedOn, today) >= REVIEW_DAYS[mark.status]
}

/**
 * The runs to review today: never-reviewed first, then the longest waiting,
 * cut to the day's review allowance.
 */
export function dueMarks(
  marks: readonly MemorisationMark[],
  today: string,
  cap: number,
): MemorisationMark[] {
  return marks
    .filter((mark) => isDue(mark, today))
    .sort((a, b) => {
      if (a.reviewedOn === null && b.reviewedOn !== null) return -1
      if (b.reviewedOn === null && a.reviewedOn !== null) return 1
      return (a.reviewedOn ?? "").localeCompare(b.reviewedOn ?? "")
    })
    .slice(0, Math.max(0, cap))
}

/**
 * The learned runs of one surah, walked in printed order from the first one due:
 * revising a surah should not open on a range that is not waiting yet.
 */
export function surahReview(
  marks: readonly MemorisationMark[],
  surah: number,
  today: string,
): MemorisationMark[] {
  const inSurah = marks
    .filter((mark) => mark.start.surah === surah)
    .sort((a, b) => compareWordRefs(a.start, b.start))
  const firstDue = inSurah.findIndex((mark) => isDue(mark, today))
  return inSurah.slice(firstDue < 0 ? 0 : firstDue)
}

/**
 * The learned runs that hold the selected range, in printed order. A selection
 * anywhere inside a learned run counts: the reader pointed at the passage, so the
 * range that holds it comes up.
 */
export function reviewFrom(
  marks: readonly MemorisationMark[],
  run: SelectionRun,
): MemorisationMark[] {
  return marks
    .filter(
      (mark) =>
        compareWordRefs(mark.start, run.end) <= 0 && compareWordRefs(mark.end, run.start) >= 0,
    )
    .sort((a, b) => compareWordRefs(a.start, b.start))
}
