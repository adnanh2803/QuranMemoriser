import { describe, expect, it } from "vitest"
import { PracticeDock } from "../../src/lib/features/memorisation/model/practice-dock.svelte"
import { clampToPage, DOCK_MARGIN } from "../../src/lib/features/mushaf/model/dock-position"

/** A phone page with the bar drawn a little inside it. */
const PAGE = { width: 390, height: 700, dockWidth: 200, dockHeight: 200 }

describe("clampToPage", () => {
  it("keeps the bar on the page, a margin in from every edge", () => {
    expect(clampToPage(-40, -10, PAGE)).toEqual({ left: DOCK_MARGIN, top: DOCK_MARGIN })
    expect(clampToPage(999, 999, PAGE)).toEqual({ left: 182, top: 492 })
  })

  it("rounds the place a drag leaves", () => {
    expect(clampToPage(12.6, 40.4, PAGE)).toEqual({ left: 13, top: 40 })
  })

  it("keeps the margin when the page is smaller than the bar", () => {
    const small = { ...PAGE, width: 100, height: 100 }
    expect(clampToPage(50, 50, small)).toEqual({ left: DOCK_MARGIN, top: DOCK_MARGIN })
  })
})

describe("PracticeDock", () => {
  it("starts at the bottom edge, unfolded", () => {
    const dock = new PracticeDock()
    expect(dock.position).toBeNull()
    expect(dock.folded).toBe(false)
  })

  it("keeps where it was left for the next visit", () => {
    const dock = new PracticeDock()
    dock.place(120, 240, PAGE)
    dock.commit()
    expect(dock.position).toEqual({ left: 120, top: 240 })
    expect(new PracticeDock().position).toEqual({ left: 120, top: 240 })
  })

  it("keeps a dragged bar on the page", () => {
    const dock = new PracticeDock()
    dock.place(380, -30, PAGE)
    expect(dock.position).toEqual({ left: 182, top: DOCK_MARGIN })
  })

  it("folds away until it is unfolded again", () => {
    const dock = new PracticeDock()
    dock.fold()
    expect(dock.folded).toBe(true)
    dock.unfold()
    expect(dock.folded).toBe(false)
  })

  it("starts over when the saved place cannot be read", () => {
    localStorage.setItem("qm.practiceDock", "not-json")
    expect(new PracticeDock().position).toBeNull()
    localStorage.setItem("qm.practiceDock", JSON.stringify({ left: "a", top: 4 }))
    expect(new PracticeDock().position).toBeNull()
  })
})
