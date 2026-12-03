import type { SelectionRun, SurahSummary, VerseKey } from "../../../domain/schemas"
import {
  type MemorisationMark,
  MemorisationRepository,
  memorisationMarkKey,
} from "../data/memorisation-repository"
import type { WordLedger } from "../data/word-ledger"
import { computeCoverage, type CoverageReport, verseWordCounts } from "./memorisation-coverage"

/** Learned runs and the coverage they add up to, for the reader. */
export class ReaderMemorisation {
  marks = $state<MemorisationMark[]>([])

  // The word grid only changes when the reader's surah index or word ledger is
  // replaced, so it is kept outside the reactive graph and rebuilt on identity.
  private cachedLedger: WordLedger | null = null
  private cachedSurahs: readonly SurahSummary[] | null = null
  private cachedWords: number[] = []

  constructor(private readonly repository: MemorisationRepository) {}

  load(): string | null {
    try {
      this.marks = this.repository.list()
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }

  has(mark: SelectionRun): boolean {
    const key = memorisationMarkKey(mark)
    return this.marks.some((item) => memorisationMarkKey(item) === key)
  }

  add(mark: SelectionRun): string | null {
    try {
      this.marks = this.repository.add(mark)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }

  remove(mark: SelectionRun): string | null {
    try {
      this.marks = this.repository.remove(mark)
      return null
    } catch (error) {
      return error instanceof Error ? error.message : String(error)
    }
  }

  /** Coverage of the saved marks, or null until the word index has loaded. */
  report(surahs: readonly SurahSummary[], ledger: WordLedger | null): CoverageReport | null {
    if (ledger === null || surahs.length === 0) return null
    if (ledger !== this.cachedLedger || surahs !== this.cachedSurahs) {
      this.cachedLedger = ledger
      this.cachedSurahs = surahs
      this.cachedWords = verseWordCounts(surahs, (key: VerseKey) => ledger.verseWordCount(key))
    }
    return computeCoverage(surahs, this.cachedWords, this.marks)
  }
}
