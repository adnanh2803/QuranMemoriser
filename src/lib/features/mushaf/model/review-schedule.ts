/**
 * When a learned range wants practising again.
 *
 * A run that is still settling comes back the next day; one graded solid waits
 * a week. The schedule is not adaptive yet: the status the reader picks is the
 * whole input, which keeps it predictable and one number to change later.
 */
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
