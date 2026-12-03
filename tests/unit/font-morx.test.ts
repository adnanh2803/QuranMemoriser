import { describe, expect, it } from "vitest"

import { neutralizeMorx } from "../../scripts/lib/font-morx.ts"

/** A `morx` table: version, unused, nChains, then the chains' bytes. */
function morxTable(version: number, nChains: number, chains = 0): Buffer {
  const out = Buffer.alloc(8 + chains)
  out.writeUInt16BE(version, 0)
  out.writeUInt32BE(nChains, 4)
  return out
}

describe("neutralizeMorx", () => {
  it("drops the chains and keeps a valid header", () => {
    // QCF_P566: version 2 with 7,008 bytes of chains.
    const morx = morxTable(2, 1, 24)
    expect(neutralizeMorx(morx)).toBe(true)
    expect(morx.readUInt16BE(0)).toBe(2)
    expect(morx.readUInt32BE(4)).toBe(0)
    expect([...morx.subarray(8)]).toEqual([...Buffer.alloc(24)])
  })

  it("keeps a version 3 table's version", () => {
    const morx = morxTable(3, 2, 8)
    expect(neutralizeMorx(morx)).toBe(true)
    expect(morx.readUInt16BE(0)).toBe(3)
    expect(morx.readUInt32BE(4)).toBe(0)
  })

  it("leaves a table with no chains untouched", () => {
    const morx = morxTable(2, 0, 8)
    const before = Buffer.from(morx)
    expect(neutralizeMorx(morx)).toBe(false)
    expect(morx).toEqual(before)
  })

  it("ignores a truncated table", () => {
    expect(neutralizeMorx(Buffer.alloc(4))).toBe(false)
  })
})
