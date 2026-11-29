import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { PageFontRegistry } from "../../src/lib/features/mushaf/data/page-fonts"

const attempts = new Map<string, number>()
const added = new Set<unknown>()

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
    if (count === 1) {
      this.status = "unloaded"
      throw new Error("offline")
    }
    this.status = "loaded"
    return this
  }
}

const originalFontFace = Object.getOwnPropertyDescriptor(globalThis, "FontFace")
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document")

beforeEach(() => {
  attempts.clear()
  added.clear()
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
})

afterEach(() => {
  if (originalFontFace) Object.defineProperty(globalThis, "FontFace", originalFontFace)
  else Reflect.deleteProperty(globalThis, "FontFace")
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument)
  else Reflect.deleteProperty(globalThis, "document")
})

describe("PageFontRegistry", () => {
  it("retries a font after a transient load failure", async () => {
    const registry = new PageFontRegistry()

    await expect(registry.ensure(7)).rejects.toThrow("offline")
    expect(registry.isReady(7)).toBe(false)
    expect(added.size).toBe(0)

    await expect(registry.ensure(7)).resolves.toBe("QCF-P007")
    expect(registry.isReady(7)).toBe(true)
    expect(attempts.get("QCF-P007")).toBe(2)
    expect(added.size).toBe(1)
  })
})
