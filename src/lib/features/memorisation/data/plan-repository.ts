import { z } from "zod"

/**
 * The daily plan's own store: which surah the reader is memorising, how many
 * ayat a day they take on, how many printed pages of recent and of older review
 * they can manage, and the day-by-day log the streak is counted from.
 *
 * The log is history, not a projection of the marks: removing a learned range
 * does not rewrite what was done on a day, so a streak cannot silently shrink.
 */
const STORAGE_KEY = "qm.plan"

/** The newest days kept in the log; older days fall off the end. */
export const MAX_LOG_DAYS = 400

const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

/** A stored plan as the sync layer exchanges and validates it. */
export const planFileSchema = z.object({
  /** The surah the plan proposes new ayat from; null until chosen. */
  surah: z.number().int().min(1).max(114).nullable().default(null),
  /** New ayat to learn in a day. */
  dailyAyat: z.number().int().min(1).max(20).default(3),
  /** Times a range is recited in a sitting before it is recorded. */
  repeats: z.number().int().min(1).max(10).default(3),
  /** Printed pages of recent review (sabqi) a day. */
  sabqiPages: z.number().int().min(1).max(60).default(15),
  /** Printed pages of older review (manzil) a day. */
  manzilPages: z.number().int().min(1).max(100).default(20),
  /** When the plan last changed here, so two devices can pick the newer one. */
  updatedAt: z.number().int().min(0).default(0),
  log: z
    .array(
      z.object({
        date: daySchema,
        learned: z.number().int().min(0),
        reviewed: z.number().int().min(0),
      }),
    )
    .default([]),
})

/** One day of the log: what was learned and how many ranges were reviewed. */
export interface PlanDay {
  date: string
  learned: number
  reviewed: number
}

export interface PlanSettings {
  surah: number | null
  dailyAyat: number
  repeats: number
  sabqiPages: number
  manzilPages: number
}

export interface PlanFile extends PlanSettings {
  /** When the plan last changed here, so two devices can pick the newer one. */
  updatedAt: number
  log: PlanDay[]
}

export const DEFAULT_PLAN: PlanFile = {
  surah: null,
  dailyAyat: 3,
  repeats: 3,
  sabqiPages: 15,
  manzilPages: 20,
  updatedAt: 0,
  log: [],
}

/** What a day's activity adds to the log. */
export interface DayDelta {
  learned?: number
  reviewed?: number
}

export class PlanRepository {
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> = localStorage) {}

  load(): PlanFile {
    const raw = this.storage.getItem(STORAGE_KEY)
    if (raw === null) return { ...DEFAULT_PLAN, log: [] }
    let value: unknown
    try {
      value = JSON.parse(raw)
    } catch (error) {
      throw new Error("The saved plan is not valid JSON", { cause: error })
    }
    return planFileSchema.parse(value)
  }

  save(file: PlanFile): PlanFile {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(file))
    return file
  }

  /** Count one day's activity and keep the log bounded. */
  record(date: string, delta: DayDelta): PlanFile {
    const file = this.load()
    const log = file.log.filter((day) => day.date !== date)
    const current = file.log.find((day) => day.date === date)
    log.push({
      date,
      learned: (current?.learned ?? 0) + (delta.learned ?? 0),
      reviewed: (current?.reviewed ?? 0) + (delta.reviewed ?? 0),
    })
    log.sort((a, b) => a.date.localeCompare(b.date))
    return this.save({ ...file, log: log.slice(-MAX_LOG_DAYS), updatedAt: Date.now() })
  }
}
