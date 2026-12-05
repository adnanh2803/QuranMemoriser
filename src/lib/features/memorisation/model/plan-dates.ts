/**
 * Local calendar days, as the plan schedules and logs them.
 *
 * A day is `YYYY-MM-DD` in the device's own timezone: a reader finishing a
 * review after midnight has done it on the new day, not the UTC one.
 */

/** A local calendar day as `YYYY-MM-DD`. */
export function localDate(now: Date): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** Whole days from one day to another; negative when `to` is the earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS)
}

/** The day `offset` days away from one, as `YYYY-MM-DD`. */
export function shiftDay(day: string, offset: number): string {
  const date = new Date(utcMidnight(day) + offset * DAY_MS)
  const year = date.getUTCFullYear()
  const month = String(date.getUTCMonth() + 1).padStart(2, "0")
  const dateOfMonth = String(date.getUTCDate()).padStart(2, "0")
  return `${year}-${month}-${dateOfMonth}`
}

/**
 * Consecutive days with activity, ending today or yesterday.
 *
 * A day still in progress does not break the run (nothing done yet today), but
 * one wholly empty day does: after two quiet days the streak has ended.
 */
export function streakOf(days: Iterable<string>, today: string): number {
  const active = new Set(days)
  if (active.size === 0) return 0
  let cursor = active.has(today) ? today : shiftDay(today, -1)
  let streak = 0
  while (active.has(cursor)) {
    streak += 1
    cursor = shiftDay(cursor, -1)
  }
  return streak
}

const DAY_MS = 86_400_000

/** Day arithmetic runs on UTC midnights of the same date, so DST cannot skew it. */
function utcMidnight(day: string): number {
  const [year, month, date] = day.split("-").map(Number)
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1)
}
