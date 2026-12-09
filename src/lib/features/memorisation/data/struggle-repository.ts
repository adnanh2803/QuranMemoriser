import { z } from "zod"
import { compareWordRefs, type SelectionRun, selectionRunSchema } from "../../../domain/schemas"
import { wordRangeBookmarkKey } from "../../mushaf/data/bookmark-repository"

/**
 * The struggle store: the printed spots a reader stumbles on while reciting.
 *
 * A struggle keeps the same shape as a learned mark — a run of printed slots in
 * mushaf order — so the selection gesture, the sheet's rules and the sitting
 * that checks them all speak the language they already know. A single hard word
 * is a one-word run; a phrase that keeps slipping is the run the reader
 * selected. Each struggle is dated the day it was marked, so the list can say
 * how long it has waited for a check.
 *
 * One run covers another: marking a phrase adopts the spots already marked
 * inside it, and dropping a word drops the struggle that holds it, so the list
 * never holds the same spot twice.
 */
const STORAGE_KEY = "qm.struggles"

/** A local calendar day, as a struggle is dated. */
const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const struggleSchema = selectionRunSchema
  .extend({ markedOn: daySchema })
  .refine(
    ({ start, end }) => compareWordRefs(start, end) <= 0,
    "A struggle must be in mushaf order",
  )
const struggleListSchema = z.array(struggleSchema)

/** A saved spot, and the day the reader marked it. */
export interface Struggle extends SelectionRun {
  markedOn: string
}

/** The stored identity of a struggle: the run it records. */
export function struggleKey(struggle: SelectionRun): string {
  return wordRangeBookmarkKey(struggle)
}

/** Whether a struggle already holds this run, both of its ends inside it. */
export function withinStruggle(struggle: SelectionRun, run: SelectionRun): boolean {
  const startsBefore = compareWordRefs(struggle.start, run.start) <= 0
  const endsAfter = compareWordRefs(struggle.end, run.end) >= 0
  return startsBefore && endsAfter
}

/** Spots the reader stumbles on, stored locally for offline use. */
export class StruggleRepository {
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> = localStorage) {}

  list(): Struggle[] {
    const raw = this.storage.getItem(STORAGE_KEY)
    if (raw === null) return []
    let value: unknown
    try {
      value = JSON.parse(raw)
    } catch (error) {
      throw new Error("Saved struggles are not valid JSON", { cause: error })
    }
    return struggleListSchema.parse(value)
  }

  /**
   * Mark a run today. A run a saved struggle already holds changes nothing,
   * and a saved struggle inside the new run gives way to it.
   */
  add(run: SelectionRun, today: string): Struggle[] {
    const parsed = struggleSchema.parse({ ...run, markedOn: today })
    const saved = this.list()
    if (saved.some((item) => withinStruggle(item, parsed))) return saved
    const kept = saved.filter((item) => !withinStruggle(parsed, item))
    kept.push(parsed)
    return this.save(sortByStart(kept))
  }

  /** Drop the struggle that holds this run. */
  remove(run: SelectionRun): Struggle[] {
    return this.save(this.list().filter((item) => !withinStruggle(item, run)))
  }

  private save(struggles: Struggle[]): Struggle[] {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(struggles))
    return struggles
  }
}

/** Mushaf order, so the list and the sitting read down the page. */
function sortByStart(struggles: Struggle[]): Struggle[] {
  return struggles.sort((a, b) => compareWordRefs(a.start, b.start))
}
