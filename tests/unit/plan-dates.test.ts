import { describe, expect, it } from "vitest"
import {
  daysBetween,
  localDate,
  shiftDay,
  streakOf,
} from "../../src/lib/features/memorisation/model/plan-dates"

describe("localDate", () => {
  it("names the day in the device's own timezone", () => {
    expect(localDate(new Date(2026, 11, 3, 23, 30))).toBe("2026-12-03")
    expect(localDate(new Date(2026, 0, 9, 0, 5))).toBe("2026-01-09")
  })
})

describe("daysBetween", () => {
  it("counts whole days in both directions and across a month", () => {
    expect(daysBetween("2026-12-03", "2026-12-03")).toBe(0)
    expect(daysBetween("2026-12-03", "2026-12-10")).toBe(7)
    expect(daysBetween("2026-12-10", "2026-12-03")).toBe(-7)
    expect(daysBetween("2026-01-31", "2026-02-01")).toBe(1)
  })
})

describe("shiftDay", () => {
  it("steps over month and year boundaries", () => {
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01")
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28")
    expect(shiftDay("2026-12-03", 0)).toBe("2026-12-03")
  })
})

describe("streakOf", () => {
  const today = "2026-12-03"

  it("is zero with no logged days", () => {
    expect(streakOf([], today)).toBe(0)
  })

  it("counts consecutive days ending today", () => {
    expect(streakOf(["2026-12-01", "2026-12-02", "2026-12-03"], today)).toBe(3)
  })

  it("survives a day still in progress", () => {
    expect(streakOf(["2026-12-01", "2026-12-02"], today)).toBe(2)
  })

  it("ends after one quiet day", () => {
    expect(streakOf(["2026-11-30", "2026-12-01"], today)).toBe(0)
  })

  it("counts only the run that reaches today", () => {
    expect(streakOf(["2026-11-01", "2026-12-02", "2026-12-03"], today)).toBe(2)
  })
})
