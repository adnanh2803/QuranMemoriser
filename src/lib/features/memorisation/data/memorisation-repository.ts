import { z } from "zod"
import { compareWordRefs, type SelectionRun, selectionRunSchema } from "../../../domain/schemas"
import { wordRangeBookmarkKey } from "../../mushaf/data/bookmark-repository"

/**
 * The memorisation store: the contiguous printed runs a reader has learned.
 *
 * A mark keeps the same shape as a word bookmark — a run of printed slots in
 * mushaf order — so the selection gesture, the sheet's predicates and the
 * coverage maths all speak the language they already know. Only the intent
 * differs, which is why the range key is shared rather than re-derived.
 *
 * Each mark also carries its place on the review ladder: the grade of its last
 * check, the rung it stands on, and the day it next wants checking. A mark
 * saved before the ladder existed stored a two-value status and a review day
 * instead; it is read once and mapped onto the ladder (a still-learning range
 * restarts, a solid one stands on the second rung), so nothing is lost.
 */
const STORAGE_KEY = "qm.memorisation"

/** How well a range was recalled; drives how soon it comes back. */
export type MarkGrade = "needs-work" | "good" | "solid"

/** A local calendar day, as the plan logs and schedules it. */
const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const rawMarkSchema = selectionRunSchema
  .extend({
    /** The verdict of the last check. */
    grade: z.enum(["needs-work", "good", "solid"]).default("good"),
    /** How far along the ladder; 0 is the day after learning. */
    stage: z.number().int().min(0).default(0),
    /** The day it next wants checking; null reads as due now. */
    dueOn: daySchema.nullable().default(null),
    /** The day the run was learned; null for marks saved before schedules. */
    learnedOn: daySchema.nullable().default(null),
    /** The day it was last checked; null when it never was. */
    checkedOn: daySchema.nullable().default(null),
    /** How often a check restarted the run at the first rung. */
    lapses: z.number().int().min(0).default(0),
    /** Before the ladder, the verdict and the review day were stored as these. */
    status: z.enum(["learning", "solid"]).optional(),
    reviewedOn: daySchema.nullable().optional(),
  })
  .refine(
    ({ start, end }) => compareWordRefs(start, end) <= 0,
    "Memorisation range must be in mushaf order",
  )

/** The rung a range saved as solid before the ladder stood on. */
const LEGACY_SOLID_STAGE = 2

/** A saved mark, with a range saved before the ladder mapped onto it. */
const markSchema = rawMarkSchema.transform((record) => {
  const { status, reviewedOn, ...mark } = record
  if (status === undefined && reviewedOn === undefined) return mark
  return {
    ...mark,
    grade: status === "learning" ? ("needs-work" as const) : mark.grade,
    stage: status === "learning" ? 0 : LEGACY_SOLID_STAGE,
    checkedOn: reviewedOn ?? mark.checkedOn,
  }
})
/** A saved mark as the sync layer exchanges it, tombstones excluded. */
export const markFileSchema = rawMarkSchema
const markListSchema = z.array(markSchema)

export interface MemorisationMark extends SelectionRun {
  grade: MarkGrade
  stage: number
  dueOn: string | null
  learnedOn: string | null
  checkedOn: string | null
  lapses: number
}

/** The stored identity of a mark: two equal runs are the same mark. */
export function memorisationMarkKey(mark: SelectionRun): string {
  return wordRangeBookmarkKey(mark)
}

/** Learned runs, stored locally for offline use. */
export class MemorisationRepository {
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> = localStorage) {}

  list(): MemorisationMark[] {
    const raw = this.storage.getItem(STORAGE_KEY)
    if (raw === null) return []
    let value: unknown
    try {
      value = JSON.parse(raw)
    } catch (error) {
      throw new Error("Saved memorisation marks are not valid JSON", { cause: error })
    }
    return markListSchema.parse(value)
  }

  /** Learn a run today at the rung and day the reader set for it. */
  add(
    run: SelectionRun,
    at: { stage: number; dueOn: string },
    today: string,
  ): MemorisationMark[] {
    const saved = this.list()
    const parsed = markSchema.parse({ ...run, ...at, learnedOn: today })
    const key = memorisationMarkKey(parsed)
    if (saved.some((item) => memorisationMarkKey(item) === key)) return saved
    saved.push(parsed)
    return this.save(saved)
  }

  remove(run: SelectionRun): MemorisationMark[] {
    const key = memorisationMarkKey(run)
    return this.save(this.list().filter((item) => memorisationMarkKey(item) !== key))
  }

  /**
   * Record one check of a saved run: its verdict, the rung it leaves and the
   * day it next wants checking. A restart counts a lapse.
   */
  check(
    run: SelectionRun,
    change: { grade: MarkGrade; stage: number; dueOn: string; lapse: boolean },
    today: string,
  ): MemorisationMark[] {
    const key = memorisationMarkKey(run)
    return this.save(
      this.list().map((item) =>
        memorisationMarkKey(item) === key
          ? {
              ...item,
              grade: change.grade,
              stage: change.stage,
              dueOn: change.dueOn,
              checkedOn: today,
              lapses: item.lapses + (change.lapse ? 1 : 0),
            }
          : item,
      ),
    )
  }

  clear(): MemorisationMark[] {
    return this.save([])
  }

  /** Store every mark at once; a sync adopts them together. */
  replace(marks: MemorisationMark[]): MemorisationMark[] {
    return this.save(markListSchema.parse(marks))
  }

  private save(marks: MemorisationMark[]): MemorisationMark[] {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(marks))
    return marks
  }
}
