import { describe, expect, it } from "vitest"
import type {
  MarkGrade,
  MemorisationMark,
} from "../../src/lib/features/memorisation/data/memorisation-repository"
import type { PlanFile } from "../../src/lib/features/memorisation/data/plan-repository"
import { wordRangeBookmarkKey } from "../../src/lib/features/mushaf/data/bookmark-repository"
import {
  applyRemote,
  type LocalProgress,
  localItems,
  mergePlan,
  planFromRow,
  planRow,
  pushBatch,
  type RemoteItem,
  snapshotOf,
} from "../../src/lib/features/sync/data/progress-map"

function mark(
  startWord: number,
  endWord: number,
  grade: MarkGrade = "good",
  dueOn: string | null = null,
): MemorisationMark {
  return {
    start: { surah: 1, ayah: 1, word: startWord },
    end: { surah: 1, ayah: 2, word: endWord },
    grade,
    stage: 0,
    dueOn,
    learnedOn: "2026-01-01",
    checkedOn: null,
    lapses: 0,
  }
}

const RANGE = {
  start: { surah: 1, ayah: 1, word: 1 },
  end: { surah: 1, ayah: 2, word: 3 },
}

const EMPTY: LocalProgress = { bookmarks: [], wordRanges: [], marks: [] }

describe("localItems", () => {
  it("keys each saved thing by its kind and range", () => {
    const items = localItems({
      bookmarks: ["1:1", "2:255"],
      wordRanges: [RANGE],
      marks: [mark(1, 3)],
    })
    expect([...items.keys()].sort()).toEqual(
      [
        "bookmark:1:1",
        "bookmark:2:255",
        `mark:${wordRangeBookmarkKey(RANGE)}`,
        `word-bookmark:${wordRangeBookmarkKey(RANGE)}`,
      ].sort(),
    )
  })

  it("carries a mark's grade and days in its payload", () => {
    const items = localItems({ ...EMPTY, marks: [mark(1, 3, "solid", "2026-01-05")] })
    const item = [...items.values()][0]
    expect(item?.payload).toMatchObject({ grade: "solid", dueOn: "2026-01-05" })
  })
})

describe("pushBatch", () => {
  it("sends a new saved thing and a changed one", () => {
    const local = localItems({ ...EMPTY, marks: [mark(1, 3, "solid"), mark(4, 6)] })
    const snapshot = { [`mark:${wordRangeBookmarkKey(mark(1, 3))}`]: "stale" }
    const batch = pushBatch(snapshot, local)
    expect(batch.upserts).toHaveLength(2)
    expect(batch.deletes).toEqual([])
  })

  it("sends a tombstone for a thing the last exchange had", () => {
    const batch = pushBatch({ "bookmark:1:1": "{}" }, localItems(EMPTY))
    expect(batch.upserts).toEqual([])
    expect(batch.deletes).toEqual([{ kind: "bookmark", key: "1:1", payload: {} }])
  })

  it("sends nothing when nothing changed", () => {
    const local = localItems({ ...EMPTY, bookmarks: ["1:1"] })
    expect(pushBatch(snapshotOf({ ...EMPTY, bookmarks: ["1:1"] }), local)).toEqual({
      upserts: [],
      deletes: [],
    })
  })
})

describe("applyRemote", () => {
  it("adds what another device learned and keeps what is here", () => {
    const rows: RemoteItem[] = [
      { kind: "bookmark", key: "2:255", payload: {}, deleted: false },
      {
        kind: "mark",
        key: wordRangeBookmarkKey(mark(4, 6)),
        payload: { ...mark(4, 6) },
        deleted: false,
      },
    ]
    const merged = applyRemote({ ...EMPTY, bookmarks: ["1:1"] }, rows)
    expect(merged.bookmarks).toEqual(["1:1", "2:255"])
    expect(merged.marks).toHaveLength(1)
    expect(merged.marks[0]?.grade).toBe("good")
  })

  it("takes a removal from another device", () => {
    const merged = applyRemote({ ...EMPTY, bookmarks: ["1:1"] }, [
      { kind: "bookmark", key: "1:1", payload: {}, deleted: true },
    ])
    expect(merged.bookmarks).toEqual([])
  })

  it("skips a row it cannot read rather than failing the sync", () => {
    const merged = applyRemote({ ...EMPTY, bookmarks: ["1:1"] }, [
      { kind: "word-bookmark", key: "nonsense", payload: {}, deleted: false },
      { kind: "bookmark", key: "999:1", payload: {}, deleted: false },
    ])
    expect(merged.bookmarks).toEqual(["1:1"])
    expect(merged.wordRanges).toEqual([])
  })
})

describe("mergePlan", () => {
  const local: PlanFile = {
    surah: 2,
    dailyAyat: 3,
    repeats: 3,
    sabqiPages: 15,
    manzilPages: 20,
    updatedAt: 10,
    log: [{ date: "2026-01-01", learned: 3, reviewed: 1 }],
  }

  it("keeps the newer settings and the busier count for a day", () => {
    const remote: PlanFile = {
      ...local,
      dailyAyat: 5,
      updatedAt: 20,
      log: [{ date: "2026-01-01", learned: 1, reviewed: 4 }],
    }
    const merged = mergePlan(local, remote)
    expect(merged.dailyAyat).toBe(5)
    expect(merged.log).toEqual([{ date: "2026-01-01", learned: 3, reviewed: 4 }])
  })

  it("keeps both devices' days in order", () => {
    const remote: PlanFile = {
      ...local,
      updatedAt: 5,
      log: [{ date: "2026-01-02", learned: 2, reviewed: 0 }],
    }
    expect(mergePlan(local, remote).log.map((day) => day.date)).toEqual([
      "2026-01-01",
      "2026-01-02",
    ])
  })

  it("stores and reads back the plan's row", () => {
    const row = planRow(local)
    expect(planFromRow(row.settings, row.log, 10)).toEqual(local)
    expect(planFromRow({}, "not a log", 0)).toBeNull()
  })
})
