import { describe, expect, it } from "vitest"
import { SelectionEngine } from "../../src/lib/features/mushaf/model/selection.svelte"

describe("SelectionEngine focus", () => {
  it("blurs nothing until the reader asks for it", () => {
    expect(new SelectionEngine().focus).toBe(false)
  })

  it("has nothing to focus while nothing is selected", () => {
    const selection = new SelectionEngine()
    selection.setFocus(true)
    expect(selection.focus).toBe(false)
  })

  it("keeps the preference on the device", () => {
    const selection = new SelectionEngine()
    selection.setFocus(true)
    expect(JSON.parse(localStorage.getItem("qm.focusSelection") ?? "null")).toBe(true)
    selection.toggleFocus()
    expect(JSON.parse(localStorage.getItem("qm.focusSelection") ?? "null")).toBe(false)
    expect(selection.focus).toBe(false)
  })
})
