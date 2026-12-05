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
 * Each mark also carries what its review wants next: a status, the day it was
 * learned and the day it was last reviewed. Marks saved before the plan
 * existed parse as solid and undated, which reads as "due now".
 */
const STORAGE_KEY = "qm.memorisation"

/** How settled a learned run is; drives how soon it comes back for review. */
export type MarkStatus = "learning" | "solid"

/** A local calendar day, as the plan logs and schedules it. */
const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const markSchema = selectionRunSchema
  .extend({
    status: z.enum(["learning", "solid"]).default("solid"),
    /** The day the run was learned; null for marks saved before schedules. */
    learnedOn: daySchema.nullable().default(null),
    /** The day it was last reviewed; null when it never was. */
    reviewedOn: daySchema.nullable().default(null),
  })
  .refine(
    ({ start, end }) => compareWordRefs(start, end) <= 0,
    "Memorisation range must be in mushaf order",
  )
/** A saved mark as the sync layer exchanges it, tombstones excluded. */
export const markFileSchema = markSchema
const markListSchema = z.array(markSchema)

export interface MemorisationMark extends SelectionRun {
  status: MarkStatus
  learnedOn: string | null
  reviewedOn: string | null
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

  /** Learn a run today; a run already saved keeps its own schedule. */
  add(run: SelectionRun, today: string): MemorisationMark[] {
    const saved = this.list()
    const parsed = markSchema.parse({ ...run, status: "learning", learnedOn: today })
    const key = memorisationMarkKey(parsed)
    if (saved.some((item) => memorisationMarkKey(item) === key)) return saved
    saved.push(parsed)
    return this.save(saved)
  }

  remove(run: SelectionRun): MemorisationMark[] {
    const key = memorisationMarkKey(run)
    return this.save(this.list().filter((item) => memorisationMarkKey(item) !== key))
  }

  /** Record one review of a saved run: its status and date move on. */
  review(run: SelectionRun, status: MarkStatus, today: string): MemorisationMark[] {
    const key = memorisationMarkKey(run)
    return this.save(
      this.list().map((item) =>
        memorisationMarkKey(item) === key ? { ...item, status, reviewedOn: today } : item,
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
