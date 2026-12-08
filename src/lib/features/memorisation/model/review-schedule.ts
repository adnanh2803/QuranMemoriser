/**
 * When a learned range wants practising again.
 *
 * A check sets the day a range comes back, from the rung it ends on, so the
 * schedule is one day to compare and one place to tune: the ladder owns the
 * intervals, and a sitting only asks which ranges are waiting.
 */
import { compareWordRefs, type SelectionRun } from "../../../domain/schemas"
import type { MarkGrade, MemorisationMark } from "../data/memorisation-repository"

/** How settled a grade says the range is; the worst comes first. */
const GRADE_ORDER: Record<MarkGrade, number> = { "needs-work": 0, good: 1, solid: 2 }

/** Whether a learned run is due for practice today. */
export function isDue(mark: MemorisationMark, today: string): boolean {
  // A mark saved before the ladder has no day yet; it is waiting at once.
  return mark.dueOn === null || mark.dueOn <= today
}

/**
 * Every run waiting today, in the order a sitting takes them: the ones graded
 * worst first, then the longest waiting. The day plan splits this list into its
 * portions and caps it by pages; nothing here knows about a budget.
 */
export function dueSorted(
  marks: readonly MemorisationMark[],
  today: string,
): MemorisationMark[] {
  return marks
    .filter((mark) => isDue(mark, today))
    .sort((a, b) => {
      const byGrade = GRADE_ORDER[a.grade] - GRADE_ORDER[b.grade]
      if (byGrade !== 0) return byGrade
      return (a.dueOn ?? "").localeCompare(b.dueOn ?? "")
    })
}

/** The runs to review today, cut to a count rather than to a page budget. */
export function dueMarks(
  marks: readonly MemorisationMark[],
  today: string,
  cap: number,
): MemorisationMark[] {
  return dueSorted(marks, today).slice(0, Math.max(0, cap))
}

/**
 * The learned runs of one surah, walked in printed order from the first one due:
 * revising a surah should not open on a range that is not waiting yet. A surah
 * with nothing due has nothing to revise, so the plan moves on to its next portion.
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
  return firstDue < 0 ? [] : inSurah.slice(firstDue)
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
