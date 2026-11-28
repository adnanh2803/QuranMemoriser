/** Reader-wide data: metadata, cached page chunks, word ledger, and ayah list. */
import { SvelteMap } from "svelte/reactivity"
import type { AyahMeta, MushafMeta, PageChunk, SurahSummary } from "../../../domain/schemas"
import type { MushafRepository } from "../data/mushaf-repository"
import type { WordLedger } from "../data/word-ledger"

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export class ReaderData {
  meta = $state<MushafMeta | null>(null)
  surahs = $state<SurahSummary[]>([])
  ayahs = $state<AyahMeta[]>([])
  ledger = $state<WordLedger | null>(null)
  readonly chunks = new SvelteMap<number, PageChunk>()

  constructor(
    private readonly repository: MushafRepository,
    private readonly onError: (message: string) => void,
  ) {}

  /** Load everything needed for offline page turns; returns a cancel handle. */
  load(pageCount: number): () => void {
    let cancelled = false
    void Promise.all([this.repository.meta(), this.repository.surahs()])
      .then(([meta, surahs]) => {
        if (cancelled) return
        this.meta = meta
        this.surahs = surahs
      })
      .catch((error: unknown) => {
        if (!cancelled) this.onError(messageOf(error))
      })

    void this.repository
      .ayahs()
      .then((ayahs) => {
        if (!cancelled) this.ayahs = ayahs
      })
      .catch((error: unknown) => {
        if (!cancelled) this.onError(messageOf(error))
      })

    for (let page = 1; page <= pageCount; page++) {
      void this.repository
        .pageChunk(page)
        .then((chunk) => {
          if (!cancelled) this.chunks.set(page, chunk)
        })
        .catch((error: unknown) => {
          if (!cancelled) this.onError(messageOf(error))
        })
    }
    void this.repository.wordLedger().then(
      (ledger) => {
        if (!cancelled) this.ledger = ledger
      },
      () => {},
    )

    return () => {
      cancelled = true
    }
  }
}
