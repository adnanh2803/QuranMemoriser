import { describe, expect, it } from "vitest"
import {
  daysFor,
  dueOnAfter,
  firstStage,
  LADDER_DAYS,
  MAX_STAGE,
  MONTHLY_DAYS,
  stageAfter,
} from "../../src/lib/features/memorisation/model/ladder"

describe("daysFor", () => {
  it("walks the published ladder from the day after learning", () => {
    expect(LADDER_DAYS).toEqual([1, 2, 4, 7, 14, 30])
    expect(daysFor(0)).toBe(1)
    expect(daysFor(1)).toBe(2)
    expect(daysFor(2)).toBe(4)
    expect(daysFor(3)).toBe(7)
    expect(daysFor(4)).toBe(14)
    expect(daysFor(5)).toBe(30)
  })

  it("comes back monthly past the last rung", () => {
    expect(daysFor(6)).toBe(MONTHLY_DAYS)
    expect(daysFor(40)).toBe(MONTHLY_DAYS)
  })
})

describe("stageAfter", () => {
  it("restarts a range that was not recalled", () => {
    expect(firstStage()).toBe(0)
    expect(stageAfter(4, "needs-work")).toBe(0)
  })

  it("climbs one rung after a good check, up to the last", () => {
    expect(stageAfter(0, "good")).toBe(1)
    expect(stageAfter(3, "good")).toBe(4)
    expect(stageAfter(MAX_STAGE, "good")).toBe(MAX_STAGE)
  })

  it("climbs two rungs after a clean check", () => {
    expect(stageAfter(0, "solid")).toBe(2)
    expect(stageAfter(3, "solid")).toBe(5)
    expect(stageAfter(MAX_STAGE, "solid")).toBe(MAX_STAGE)
  })
})

describe("dueOnAfter", () => {
  it("puts the next check on the rung's own day", () => {
    expect(dueOnAfter("2026-12-05", 0)).toBe("2026-12-06")
    expect(dueOnAfter("2026-12-05", 3)).toBe("2026-12-12")
    expect(dueOnAfter("2026-12-28", 2)).toBe("2027-01-01")
  })

  it("never puts the next check past one whole cycle", () => {
    expect(dueOnAfter("2026-12-05", 5, 20)).toBe("2026-12-25")
    expect(dueOnAfter("2026-12-05", 0, 20)).toBe("2026-12-06")
  })
})
