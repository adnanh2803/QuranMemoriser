/**
 * Turning the local progress into the rows the server stores, and back.
 *
 * Everything here is a pure function of the saved state, so the exchange can be
 * tested without a network: the snapshot says what was last exchanged, the local
 * stores say what is saved now, and the difference is what has to travel.
 *
 * Saved things are one row each. Two devices therefore never overwrite ranges
 * the other learned, and a removal is a tombstone that can reach the device
 * that still has it.
 */
import {
  parseVerseKey,
  selectionRunSchema,
  type VerseKey,
  verseKeySchema,
} from "../../../domain/schemas"
import {
  type WordRangeBookmark,
  wordRangeBookmarkKey,
} from "../../mushaf/data/bookmark-repository"
import {
  markFileSchema,
  type MemorisationMark,
  memorisationMarkKey,
} from "../../memorisation/data/memorisation-repository"
import {
  MAX_LOG_DAYS,
  type PlanDay,
  type PlanFile,
  planFileSchema,
} from "../../memorisation/data/plan-repository"

export type ItemKind = "bookmark" | "word-bookmark" | "mark"

/** One saved thing, as it is exchanged. */
export interface SavedItem {
  kind: ItemKind
  key: string
  payload: Record<string, unknown>
}

/** One row from the server: a saved thing, or a tombstone for a removed one. */
export interface RemoteItem extends SavedItem {
  deleted: boolean
}

/** What the local stores hold. */
export interface LocalProgress {
  bookmarks: VerseKey[]
  wordRanges: WordRangeBookmark[]
  marks: MemorisationMark[]
}

/** What the last exchange has to change on the server. */
export interface PushBatch {
  upserts: SavedItem[]
  deletes: SavedItem[]
}

export function itemId(kind: ItemKind, key: string): string {
  return `${kind}:${key}`
}

/** Every saved thing, keyed by `kind:key`. */
export function localItems(state: LocalProgress): Map<string, SavedItem> {
  const items = new Map<string, SavedItem>()
  for (const key of state.bookmarks) {
    items.set(itemId("bookmark", key), { kind: "bookmark", key, payload: {} })
  }
  for (const range of state.wordRanges) {
    const key = wordRangeBookmarkKey(range)
    items.set(itemId("word-bookmark", key), {
      kind: "word-bookmark",
      key,
      payload: { start: range.start, end: range.end },
    })
  }
  for (const mark of state.marks) {
    const key = memorisationMarkKey(mark)
    items.set(itemId("mark", key), {
      kind: "mark",
      key,
      payload: markPayload(mark),
    })
  }
  return items
}

/** The hash of every saved thing, as the snapshot keeps it. */
export function snapshotOf(state: LocalProgress): Record<string, string> {
  const snapshot: Record<string, string> = {}
  for (const [id, item] of localItems(state)) snapshot[id] = payloadHash(item.payload)
  return snapshot
}

/** The rows to send: what is new or changed, and what was removed. */
export function pushBatch(
  snapshot: Record<string, string>,
  local: Map<string, SavedItem>,
): PushBatch {
  const batch: PushBatch = { upserts: [], deletes: [] }
  for (const [id, item] of local) {
    if (snapshot[id] !== payloadHash(item.payload)) batch.upserts.push(item)
  }
  for (const id of Object.keys(snapshot)) {
    if (local.has(id)) continue
    const { kind, key } = splitId(id)
    if (kind !== null) batch.deletes.push({ kind, key, payload: {} })
  }
  return batch
}

/**
 * Apply the server's rows to the local state.
 *
 * A tombstone wins over a saved thing, and a saved mark's dates come from the
 * server, which last wrote them. Rows that cannot be parsed are skipped rather
 * than failing the whole sync: one bad row must not block the rest.
 */
export function applyRemote(state: LocalProgress, rows: readonly RemoteItem[]): LocalProgress {
  const bookmarks = new Map<string, VerseKey>()
  for (const key of state.bookmarks) bookmarks.set(key, key)
  const wordRanges = new Map<string, WordRangeBookmark>()
  for (const range of state.wordRanges) wordRanges.set(wordRangeBookmarkKey(range), range)
  const marks = new Map<string, MemorisationMark>()
  for (const mark of state.marks) marks.set(memorisationMarkKey(mark), mark)

  for (const row of rows) {
    if (row.kind === "bookmark") {
      if (row.deleted) bookmarks.delete(row.key)
      else if (verseKeySchema.safeParse(row.key).success) bookmarks.set(row.key, row.key)
    } else if (row.kind === "word-bookmark") {
      if (row.deleted) wordRanges.delete(row.key)
      else {
        const parsed = selectionRunSchema.safeParse(row.payload)
        if (parsed.success) wordRanges.set(row.key, parsed.data)
      }
    } else if (row.kind === "mark") {
      if (row.deleted) marks.delete(row.key)
      else {
        const parsed = markFileSchema.safeParse(row.payload)
        if (parsed.success) marks.set(row.key, parsed.data)
      }
    }
  }

  return {
    bookmarks: [...bookmarks.values()].sort((a, b) => compareKeys(a, b)),
    wordRanges: [...wordRanges.values()],
    marks: [...marks.values()],
  }
}

/** Merge two plans: the newer settings, and the busier count for each day. */
export function mergePlan(local: PlanFile, remote: PlanFile): PlanFile {
  const newer = (remote.updatedAt ?? 0) > (local.updatedAt ?? 0) ? remote : local
  const days = new Map<string, PlanDay>()
  for (const day of [...local.log, ...remote.log]) {
    const seen = days.get(day.date)
    // A day already counted by one device is not counted twice, so a repeated
    // sync cannot inflate a streak.
    days.set(day.date, {
      date: day.date,
      learned: Math.max(seen?.learned ?? 0, day.learned),
      reviewed: Math.max(seen?.reviewed ?? 0, day.reviewed),
    })
  }
  const log = [...days.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_LOG_DAYS)
  return { ...newer, log }
}

/** The plan's row: its settings and log, without the local timestamp. */
export function planRow(plan: PlanFile): { settings: unknown; log: PlanDay[] } {
  return {
    settings: {
      surah: plan.surah,
      dailyAyat: plan.dailyAyat,
      repeats: plan.repeats,
      reviewCap: plan.reviewCap,
    },
    log: plan.log,
  }
}

/** A plan from a server row, or null when the row cannot be read. */
export function planFromRow(settings: unknown, log: unknown, updatedAt: number): PlanFile | null {
  const parsed = planFileSchema.safeParse({
    ...(typeof settings === "object" && settings !== null ? settings : {}),
    log,
    updatedAt,
  })
  return parsed.success ? parsed.data : null
}

/** A mark's exchanged payload, validated on the way in. */
export function markPayload(mark: MemorisationMark): Record<string, unknown> {
  return {
    start: mark.start,
    end: mark.end,
    grade: mark.grade,
    stage: mark.stage,
    dueOn: mark.dueOn,
    learnedOn: mark.learnedOn,
    checkedOn: mark.checkedOn,
    lapses: mark.lapses,
  }
}

/** The payload's hash, so a change from the last exchange shows up. */
export function payloadHash(payload: Record<string, unknown>): string {
  return JSON.stringify(payload)
}

function splitId(id: string): { kind: ItemKind | null; key: string } {
  const at = id.indexOf(":")
  const kind = id.slice(0, at)
  const key = id.slice(at + 1)
  if (kind === "bookmark" || kind === "word-bookmark" || kind === "mark") return { kind, key }
  return { kind: null, key }
}

function compareKeys(a: VerseKey, b: VerseKey): number {
  const left = parseVerseKey(a)
  const right = parseVerseKey(b)
  if (left === null || right === null) return a.localeCompare(b)
  return left[0] - right[0] || left[1] - right[1]
}
