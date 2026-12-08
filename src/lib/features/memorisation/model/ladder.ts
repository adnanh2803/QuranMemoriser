/**
 * The hifz review ladder: when a learned range wants checking again.
 *
 * Published hifz practice walks a range from the day after it is learned — 1, 2,
 * 4, 7, 14 and 30 days, then monthly (`Quran Memorizer`, `Hifzly`). A failed
 * check restarts the range at the first rung; a good one climbs a rung, and a
 * clean one may climb two, "stretching the next gap a little".
 *
 * The rung is kept on the mark itself, so the schedule is one number to read and
 * one place to change when the ladder is tuned.
 */
import type { MarkGrade } from "../data/memorisation-repository"
import { shiftDay } from "./plan-dates"

export const LADDER_DAYS = [1, 2, 4, 7, 14, 30] as const
/** Beyond the ladder, a range comes back once a month. */
export const MONTHLY_DAYS = 30
/** The last rung a check can reach: twelve months out. */
export const MAX_STAGE = 6

/** Days until the range is due, at its rung. */
export function daysFor(stage: number): number {
  return LADDER_DAYS[stage] ?? MONTHLY_DAYS
}

/**
 * Where a check leaves the rung. A range that was not recalled restarts at the
 * first rung, however far along it was; a good check climbs one rung, and a
 * clean one two, stretching the next gap a little.
 */
export function stageAfter(stage: number, grade: MarkGrade): number {
  if (grade === "needs-work") return 0
  const climb = grade === "solid" ? 2 : 1
  return Math.min(stage + climb, MAX_STAGE)
}

/**
 * The day a range checked today wants checking again. Nothing rests longer than
 * one whole revision cycle, so a range on a late rung still comes back while the
 * reader is working through everything they know.
 */
export function dueOnAfter(today: string, stage: number, cycleDays?: number): string {
  const days = Math.min(daysFor(stage), cycleDays ?? Number.POSITIVE_INFINITY)
  return shiftDay(today, Math.max(1, days))
}

/** The rung a range starts on when it is learned. */
export function firstStage(): number {
  return 0
}
