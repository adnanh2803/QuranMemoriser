import { describe, expect, it } from "vitest"
import {
  lineMetrics,
  naturalWidthEm,
  shouldCentreLine,
  shrinkPercent,
} from "../../src/lib/features/mushaf/model/settle"

describe("shrinkPercent", () => {
  it("shrinks a line just under the measure", () => {
    expect(shrinkPercent(110, 100)).toBe("90.455%")
  })
})

describe("shouldCentreLine", () => {
  const base = { avail: 100, centreBelow: 0.55 }

  it("centres a short opening-folio line", () => {
    expect(shouldCentreLine({ ...base, width: 50 })).toBe(true)
  })

  it("justifies a line that is not short enough", () => {
    expect(shouldCentreLine({ ...base, width: 60 })).toBe(false)
  })

  it("justifies a line just above the threshold", () => {
    expect(shouldCentreLine({ ...base, width: 56 })).toBe(false)
  })

  it("never centres when the threshold is disabled", () => {
    expect(shouldCentreLine({ ...base, width: 10, centreBelow: 0 })).toBe(false)
  })
})

describe("naturalWidthEm", () => {
  it("adds the reader's gap between each pair of words", () => {
    expect(naturalWidthEm([2, 3, 4], 0.5)).toBeCloseTo(10, 5)
  })

  it("adds no gap to a one-word line", () => {
    expect(naturalWidthEm([2.5], 0.5)).toBe(2.5)
  })

  it("ignores an empty line and a negative gap", () => {
    expect(naturalWidthEm([], 0.5)).toBe(0)
    expect(naturalWidthEm([2, 2], -1)).toBe(4)
  })
})

describe("lineMetrics", () => {
  it("shrinks a line that overflows, gaps included", () => {
    const metrics = lineMetrics({ naturalEm: 20, availEm: 19, centreBelow: 0 })
    expect(metrics.shrink).toBe(shrinkPercent(20, 19))
    expect(metrics.centre).toBe(false)
  })

  it("centres a short opening line without shrinking", () => {
    const metrics = lineMetrics({ naturalEm: 10, availEm: 20, centreBelow: 0.55 })
    expect(metrics.shrink).toBeNull()
    expect(metrics.centre).toBe(true)
  })

  it("justifies a line that fits but is not short enough", () => {
    const metrics = lineMetrics({ naturalEm: 15, availEm: 20, centreBelow: 0.55 })
    expect(metrics.shrink).toBeNull()
    expect(metrics.centre).toBe(false)
  })
})
