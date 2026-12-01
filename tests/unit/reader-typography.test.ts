import { describe, expect, it } from "vitest"
import { ReaderTypography } from "../../src/lib/features/mushaf/model/reader-typography.svelte"

describe("ReaderTypography", () => {
  it("starts from the stored setting", () => {
    localStorage.setItem(
      "qm.typography",
      JSON.stringify({ lineRatio: 1.7, wordGapEm: 0.2, align: "center" }),
    )
    expect(new ReaderTypography().value).toEqual({
      lineRatio: 1.7,
      wordGapEm: 0.2,
      align: "center",
    })
  })

  it("persists every change", () => {
    const typography = new ReaderTypography()
    typography.apply({ lineRatio: 1.8, wordGapEm: 0.4, align: "center" })
    expect(typography.value).toEqual({ lineRatio: 1.8, wordGapEm: 0.4, align: "center" })
    expect(JSON.parse(localStorage.getItem("qm.typography") ?? "null")).toEqual({
      lineRatio: 1.8,
      wordGapEm: 0.4,
      align: "center",
    })
  })

  it("resets to the print and stores that", () => {
    const typography = new ReaderTypography()
    typography.apply({ lineRatio: 1.9, wordGapEm: 0.5, align: "center" })
    typography.reset()
    expect(typography.value).toEqual({ lineRatio: null, wordGapEm: 0, align: "justify" })
    expect(JSON.parse(localStorage.getItem("qm.typography") ?? "null")).toEqual({
      lineRatio: null,
      wordGapEm: 0,
      align: "justify",
    })
  })
})
