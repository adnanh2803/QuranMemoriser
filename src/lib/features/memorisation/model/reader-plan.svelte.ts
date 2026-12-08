import {
  DEFAULT_PLAN,
  type PlanDay,
  type PlanFile,
  type PlanRepository,
  type PlanSettings,
} from "../data/plan-repository"
import { localDate, streakOf } from "./plan-dates"

/** The daily plan's settings and log, kept for the reader across reloads. */
export class ReaderPlan {
  settings = $state<PlanSettings>({
    surah: DEFAULT_PLAN.surah,
    dailyAyat: DEFAULT_PLAN.dailyAyat,
    repeats: DEFAULT_PLAN.repeats,
    sabqiPages: DEFAULT_PLAN.sabqiPages,
    manzilPages: DEFAULT_PLAN.manzilPages,
  })
  log = $state<PlanDay[]>([])
  /** When the plan last changed here; the sync layer keeps the newer one. */
  private touchedAt = $state(0)

  /** Days with any activity; a streak is counted over these. */
  private readonly activeDays = $derived(
    this.log.filter((day) => day.learned + day.reviewed > 0).map((day) => day.date),
  )
  /** Consecutive active days ending today or yesterday. */
  get streak(): number {
    return streakOf(this.activeDays, localDate(this.clock()))
  }

  constructor(
    private readonly repository: PlanRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** Today, as the log and the schedule date a day. */
  get today(): string {
    return localDate(this.clock())
  }

  /** The log's newest days, oldest first, for the panel's strip. */
  get recentDays(): PlanDay[] {
    return this.log.slice(-14)
  }

  load(): string | null {
    try {
      this.apply(this.repository.load())
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  /** The whole plan, as the sync layer exchanges it. */
  current(): PlanFile {
    return this.file()
  }

  /** Adopt a plan merged with another device's, keeping its own timestamp. */
  adopt(file: PlanFile): string | null {
    try {
      this.apply(this.repository.save(file))
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  setSurah(surah: number | null): string | null {
    const value = surah === null ? null : Math.min(114, Math.max(1, Math.trunc(surah)))
    return this.commit({ ...this.file(), surah: value })
  }

  setDailyAyat(ayat: number): string | null {
    const value = Math.min(20, Math.max(1, Math.trunc(ayat)))
    return this.commit({ ...this.file(), dailyAyat: value })
  }

  setRepeats(repeats: number): string | null {
    const value = Math.min(10, Math.max(1, Math.trunc(repeats)))
    return this.commit({ ...this.file(), repeats: value })
  }

  /** How many printed pages of recent review the day may take. */
  setSabqiPages(pages: number): string | null {
    const value = Math.min(60, Math.max(1, Math.trunc(pages)))
    return this.commit({ ...this.file(), sabqiPages: value })
  }

  /** How many printed pages of older review the day may take. */
  setManzilPages(pages: number): string | null {
    const value = Math.min(100, Math.max(1, Math.trunc(pages)))
    return this.commit({ ...this.file(), manzilPages: value })
  }

  /** Count ayat learned into the log and persist it. */
  noteLearned(verses: number): string | null {
    if (verses <= 0) return null
    try {
      const file = this.repository.record(this.today, { learned: verses })
      this.apply(file)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  /** Count one reviewed range into the log and persist it. */
  noteReviewed(count = 1): string | null {
    if (count <= 0) return null
    try {
      const file = this.repository.record(this.today, { reviewed: count })
      this.apply(file)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  private file(): PlanFile {
    return { ...this.settings, log: this.log, updatedAt: this.touchedAt }
  }

  private commit(next: PlanFile): string | null {
    try {
      this.apply(this.repository.save({ ...next, updatedAt: Date.now() }))
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  private apply(file: PlanFile): void {
    this.settings = {
      surah: file.surah,
      dailyAyat: file.dailyAyat,
      repeats: file.repeats,
      sabqiPages: file.sabqiPages,
      manzilPages: file.manzilPages,
    }
    this.log = file.log
    this.touchedAt = file.updatedAt
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
