import { describe, expect, it } from "vitest"

import { BSML_BASMALAH, bsmlBasmalahGlyphs } from "../../scripts/lib/basmalah.ts"

describe("bsmlBasmalahGlyphs", () => {
  it("drops the page-1 fourth slot, which QCF_BSML draws as a second bismi", () => {
    expect(bsmlBasmalahGlyphs("\uFB51|\uFB52|\uFB53|\uFB54")).toBe(BSML_BASMALAH)
    expect(BSML_BASMALAH.split("|")).toHaveLength(3)
  })

  it("rejects a layout file whose basmalah slots have changed", () => {
    expect(() => bsmlBasmalahGlyphs("\uFB51|\uFB52|\uFB53")).toThrow()
    expect(() => bsmlBasmalahGlyphs("\uFC41|\uFC42|\uFC43|\uFC44")).toThrow()
  })
})
