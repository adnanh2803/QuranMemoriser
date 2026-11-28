import { describe, expect, it, vi } from "vitest"
import type { MushafRepository } from "../../src/lib/features/mushaf/data/mushaf-repository"
import { ReaderData } from "../../src/lib/features/mushaf/model/reader-data.svelte"

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

function repository(overrides: Record<string, unknown> = {}): MushafRepository {
  return {
    meta: async () => ({}),
    surahs: async () => [],
    ayahs: async () => [{ surah: 1, ayah: 1, page: 1 }],
    pageChunk: async (page: number) => ({ page, lines: [] }),
    wordLedger: async () => null,
    ...overrides,
  } as unknown as MushafRepository
}

describe("ReaderData", () => {
  it("loads metadata, ayahs, chunks, and the ledger", async () => {
    const data = new ReaderData(repository(), vi.fn())
    data.load(3)
    await flush()

    expect(data.meta).toEqual({})
    expect(data.ayahs).toHaveLength(1)
    expect(data.chunks.get(1)?.page).toBe(1)
    expect(data.chunks.get(3)?.page).toBe(3)
    expect(data.ledger).toBeNull()
  })

  it("reports load failures through the error callback", async () => {
    const onError = vi.fn()
    const data = new ReaderData(
      repository({ meta: async () => Promise.reject(new Error("no meta")) }),
      onError,
    )
    data.load(1)
    await flush()

    expect(onError).toHaveBeenCalledWith("no meta")
  })

  it("ignores results that arrive after cancellation", async () => {
    let resolveMeta: (value: unknown) => void = () => {}
    const pending = new Promise((resolve) => {
      resolveMeta = resolve
    })
    const data = new ReaderData(repository({ meta: () => pending }), vi.fn())
    const cancel = data.load(1)
    cancel()
    resolveMeta({ juzPages: [] })
    await flush()

    expect(data.meta).toBeNull()
  })
})
