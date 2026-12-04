import type { SelectionRun, SurahSummary, VerseKey } from "../../../domain/schemas"
import {
  type MemorisationMark,
  MemorisationRepository,
  memorisationMarkKey,
} from "../data/memorisation-repository"
import type { WordLedger } from "../data/word-ledger"
import { computeCoverage, type CoverageReport, verseWordCounts } from "./memorisation-coverage"

/** Whether the learned rules are drawn on the sheet; a reader preference. */
const SHOW_KEY = "qm.showMemorisation"

/** Learned runs and the coverage they add up to, for the reader. */
export class ReaderMemorisation {
  marks = $state<MemorisationMark[]>([])
  /** Marks are shown unless the reader has turned them off. */
  show = $state(localStorage.getItem(SHOW_KEY) !== "false")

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

  /** The marks to paint, or none while the reader has hidden them. */
  get visibleMarks(): MemorisationMark[] {
    return this.show ? this.marks : []
  }

  /** Hide or show the painted marks; one preference per device. */
  setShow(show: boolean): void {
    this.show = show
    localStorage.setItem(SHOW_KEY, String(show))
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
