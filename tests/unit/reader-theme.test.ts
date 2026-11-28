import { describe, expect, it } from "vitest"
import { nextTheme, THEMES, themeColor } from "../../src/lib/features/mushaf/model/reader-theme"

describe("reader themes", () => {
  it("cycles through the three themes", () => {
    expect(nextTheme(undefined)).toBe("parchment")
    expect(nextTheme("parchment")).toBe("sepia")
    expect(nextTheme("sepia")).toBe("night")
    expect(nextTheme("night")).toBe("parchment")
    expect(nextTheme("unknown")).toBe("parchment")
  })

  it("has a colour for every theme", () => {
    for (const theme of THEMES) {
      expect(themeColor(theme)).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})
