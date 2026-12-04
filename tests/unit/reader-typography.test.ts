import { describe, expect, it } from "vitest"
import { ReaderTypography } from "../../src/lib/features/mushaf/model/reader-typography.svelte"
import { MAX_SIZE_SCALE } from "../../src/lib/features/mushaf/model/typography"

describe("ReaderTypography", () => {
  it("starts from the stored setting", () => {
    localStorage.setItem(
      "qm.typography",
      JSON.stringify({ lineRatio: 1.7, wordGapEm: 0.2, align: "center", sizeScale: 1.3 }),
    )
    expect(new ReaderTypography().value).toEqual({
      lineRatio: 1.7,
      wordGapEm: 0.2,
      align: "center",
      sizeScale: 1.3,
    })
  })

  it("persists every change", () => {
    const typography = new ReaderTypography()
    const base = { lineRatio: 1.8, wordGapEm: 0.4, align: "center" } as const
    typography.apply({ ...base, sizeScale: 1 })
    expect(typography.value).toEqual({ ...base, sizeScale: 1 })
    expect(JSON.parse(localStorage.getItem("qm.typography") ?? "null")).toEqual({
      ...base,
      sizeScale: 1,
    })
  })

  it("steps the text size and keeps it on the step", () => {
    const typography = new ReaderTypography()
    typography.increaseSize()
    expect(typography.sizeScale).toBe(1.1)
    typography.increaseSize()
    expect(typography.sizeScale).toBe(1.2)
    typography.decreaseSize()
    expect(typography.sizeScale).toBe(1.1)
    typography.resetSize()
    expect(typography.sizeScale).toBe(1)
  })

  it("stops at the largest text size", () => {
    const typography = new ReaderTypography()
    for (let step = 0; step < 20; step++) typography.increaseSize()
    expect(typography.sizeScale).toBe(MAX_SIZE_SCALE)
  })

  it("resets to the print and stores that", () => {
    const typography = new ReaderTypography()
    typography.apply({
      lineRatio: 1.9,
      wordGapEm: 0.5,
      align: "center",
      sizeScale: 1.5,
    })
    typography.reset()
    expect(typography.value).toEqual({
      lineRatio: null,
      wordGapEm: 0,
      align: "justify",
      sizeScale: 1,
    })
    expect(JSON.parse(localStorage.getItem("qm.typography") ?? "null")).toEqual({
      lineRatio: null,
      wordGapEm: 0,
      align: "justify",
      sizeScale: 1,
    })
  })
})
