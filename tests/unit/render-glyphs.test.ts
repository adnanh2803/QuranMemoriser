import { describe, expect, it } from "vitest"
import { renderGlyph } from "../../scripts/lib/render-glyphs"

describe("renderGlyph", () => {
  it("swaps a presentation form for its shaping-free twin", () => {
    expect(renderGlyph("\uFB6E")).toBe(">")
  })

  it("swaps only the mapped codepoint inside multi-glyph words", () => {
    expect(renderGlyph("\uFB6E\uFB6F")).toBe(">\uFB6F")
  })

  it("leaves every other glyph unchanged", () => {
    expect(renderGlyph("\uFB6F \uFB70")).toBe("\uFB6F \uFB70")
  })
})
