import { describe, expect, it } from "vitest"
import {
  clampPage,
  LAST_PAGE_KEY,
  PAGE_COUNT,
  restorePage,
} from "../../src/lib/features/mushaf/model/reader-page"

describe("PAGE_COUNT", () => {
  it("covers the Madani mushaf", () => {
    expect(PAGE_COUNT).toBe(604)
  })
})

describe("clampPage", () => {
  it("keeps valid pages unchanged", () => {
    expect(clampPage(1)).toBe(1)
    expect(clampPage(300)).toBe(300)
    expect(clampPage(PAGE_COUNT)).toBe(PAGE_COUNT)
  })

  it("clamps below one up to the first page", () => {
    expect(clampPage(0)).toBe(1)
    expect(clampPage(-5)).toBe(1)
  })

  it("clamps past the last page down to it", () => {
    expect(clampPage(PAGE_COUNT + 1)).toBe(PAGE_COUNT)
    expect(clampPage(999)).toBe(PAGE_COUNT)
  })
})

describe("restorePage", () => {
  it("starts at the first page when nothing is saved", () => {
    expect(restorePage()).toBe(1)
  })

  it("returns the saved page when it is valid", () => {
    localStorage.setItem(LAST_PAGE_KEY, "147")
    expect(restorePage()).toBe(147)
  })

  it("falls back to the first page for out-of-range values", () => {
    localStorage.setItem(LAST_PAGE_KEY, "999")
    expect(restorePage()).toBe(1)
    localStorage.setItem(LAST_PAGE_KEY, "0")
    expect(restorePage()).toBe(1)
  })

  it("falls back to the first page for non-numeric values", () => {
    localStorage.setItem(LAST_PAGE_KEY, "abc")
    expect(restorePage()).toBe(1)
  })
})
