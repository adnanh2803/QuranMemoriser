import { describe, expect, it } from "vitest"
import { shouldCentreLine, shrinkPercent } from "../../src/lib/features/mushaf/model/settle"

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
