import { describe, expect, it } from "vitest"
import { shouldCentreLine, shrinkPercent } from "../../src/lib/features/mushaf/model/settle"

describe("shrinkPercent", () => {
  it("shrinks a line just under the measure", () => {
    expect(shrinkPercent(110, 100)).toBe("90.455%")
  })
})

describe("shouldCentreLine", () => {
  const base = { avail: 100, em: 20, words: 5, centreBelow: 0.55 }

  it("centres a short line whose gaps still fit", () => {
    expect(shouldCentreLine({ ...base, width: 50 })).toBe(true)
  })

  it("justifies a line that is not short enough", () => {
    expect(shouldCentreLine({ ...base, width: 60 })).toBe(false)
  })

  it("justifies when the centred gaps would overflow", () => {
    expect(shouldCentreLine({ ...base, width: 50, em: 60 })).toBe(false)
  })

  it("never centres when the threshold is disabled", () => {
    expect(shouldCentreLine({ ...base, width: 10, words: 1, em: 60, centreBelow: 0 })).toBe(false)
  })

  it("always centres a single-word short opening line", () => {
    expect(shouldCentreLine({ ...base, width: 10, words: 1, em: 60 })).toBe(true)
  })
})
