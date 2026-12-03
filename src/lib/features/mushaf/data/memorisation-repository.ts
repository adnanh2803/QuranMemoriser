import { z } from "zod"
import { compareWordRefs, type SelectionRun, selectionRunSchema } from "../../../domain/schemas"
import { wordRangeBookmarkKey } from "./bookmark-repository"

/**
 * The memorisation store: the contiguous printed runs a reader has learned.
 *
 * A mark keeps the same shape as a word bookmark — a run of printed slots in
 * mushaf order — so the selection gesture, the sheet's predicates and the
 * coverage maths all speak the language they already know. Only the intent
 * differs, which is why the range key is shared rather than re-derived.
 */
const STORAGE_KEY = "qm.memorisation"

const markSchema = selectionRunSchema.refine(
  ({ start, end }) => compareWordRefs(start, end) <= 0,
  "Memorisation range must be in mushaf order",
)
const markListSchema = z.array(markSchema)

export interface MemorisationMark extends SelectionRun {}

/** The stored identity of a mark: two equal runs are the same mark. */
export function memorisationMarkKey(mark: MemorisationMark): string {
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

  add(mark: MemorisationMark): MemorisationMark[] {
    const saved = this.list()
    const parsed = markSchema.parse(mark)
    const key = memorisationMarkKey(parsed)
    if (!saved.some((item) => memorisationMarkKey(item) === key)) saved.push(parsed)
    return this.save(saved)
  }

  remove(mark: MemorisationMark): MemorisationMark[] {
    const key = memorisationMarkKey(mark)
    return this.save(this.list().filter((item) => memorisationMarkKey(item) !== key))
  }

  clear(): MemorisationMark[] {
    return this.save([])
  }

  private save(marks: MemorisationMark[]): MemorisationMark[] {
    this.storage.setItem(STORAGE_KEY, JSON.stringify(marks))
    return marks
  }
}
