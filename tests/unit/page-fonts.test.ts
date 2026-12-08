import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { PageFontRegistry } from "../../src/lib/features/mushaf/data/page-fonts"

const attempts = new Map<string, number>()
const added = new Set<unknown>()
/** Loads still to fail, so a test can ask for a transient offline error. */
let failures = 0

class FakeFontFace {
  readonly family: string
  readonly source: string
  status: FontFaceLoadStatus = "unloaded"

  constructor(family: string, source: string) {
    this.family = family
    this.source = source
  }

  async load(): Promise<unknown> {
    this.status = "loading"
    const count = (attempts.get(this.family) ?? 0) + 1
    attempts.set(this.family, count)
    if (failures > 0) {
      failures -= 1
      this.status = "unloaded"
      throw new Error("offline")
    }
    this.status = "loaded"
    return this
  }
}

const originalFontFace = Object.getOwnPropertyDescriptor(globalThis, "FontFace")
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document")
const originalFetch = Object.getOwnPropertyDescriptor(globalThis, "fetch")

beforeEach(() => {
  attempts.clear()
  added.clear()
  failures = 0
  Object.defineProperty(globalThis, "FontFace", {
    configurable: true,
    writable: true,
    value: FakeFontFace,
  })
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    writable: true,
    value: {
      fonts: {
        add: (face: unknown) => added.add(face),
        delete: (face: unknown) => added.delete(face),
        check: () => true,
        load: async () => [],
      },
    },
  })
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    writable: true,
    value: async () => ({
      ok: true,
      json: async () => ({ "007": "QCF_P007.abcdef01.woff2" }),
    }),
  })
})

afterEach(() => {
  if (originalFontFace) Object.defineProperty(globalThis, "FontFace", originalFontFace)
  else Reflect.deleteProperty(globalThis, "FontFace")
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument)
  else Reflect.deleteProperty(globalThis, "document")
  if (originalFetch) Object.defineProperty(globalThis, "fetch", originalFetch)
  else Reflect.deleteProperty(globalThis, "fetch")
})

describe("PageFontRegistry", () => {
  it("retries a font after a transient load failure", async () => {
    const registry = new PageFontRegistry()
    failures = 1

    await expect(registry.ensure(7)).rejects.toThrow("offline")
    expect(registry.isReady(7)).toBe(false)
    expect(added.size).toBe(0)

    await expect(registry.ensure(7)).resolves.toBe("QCF-P007")
    expect(registry.isReady(7)).toBe(true)
    expect(attempts.get("QCF-P007")).toBe(2)
    expect(added.size).toBe(1)
  })

  it("loads the content-hashed font file the build lists", async () => {
    const registry = new PageFontRegistry()

    await registry.ensure(7)

    expect((added.values().next().value as FakeFontFace).source).toContain(
      "fonts/pages/QCF_P007.abcdef01.woff2",
    )
  })
})
