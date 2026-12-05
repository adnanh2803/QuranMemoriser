import type { SelectionRun, SurahSummary, VerseKey } from "../../../domain/schemas"
import {
  type MarkStatus,
  type MemorisationMark,
  MemorisationRepository,
  memorisationMarkKey,
} from "../data/memorisation-repository"
import type { WordLedger } from "../../mushaf/data/word-ledger"
import { computeCoverage, type CoverageReport, verseWordCounts } from "./memorisation-coverage"
import { localDate } from "./plan-dates"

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

  constructor(
    private readonly repository: MemorisationRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** Today, as the store and the plan date a mark. */
  get today(): string {
    return localDate(this.clock())
  }

  load(): string | null {
    try {
      this.marks = this.repository.list()
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  /** Adopt the marks merged with another device's. */
  apply(marks: MemorisationMark[]): string | null {
    try {
      this.marks = this.repository.replace(marks)
      return null
    } catch (error) {
      return messageOf(error)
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
      this.marks = this.repository.add(mark, this.today)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  remove(mark: SelectionRun): string | null {
    try {
      this.marks = this.repository.remove(mark)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  /** Record one review: how settled the run is, and when it was seen. */
  review(mark: SelectionRun, status: MarkStatus): string | null {
    try {
      this.marks = this.repository.review(mark, status, this.today)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  /** Printed words per verse, or null until the surah index and ledger are in. */
  wordsPerVerse(surahs: readonly SurahSummary[], ledger: WordLedger | null): number[] | null {
    if (ledger === null || surahs.length === 0) return null
    if (ledger !== this.cachedLedger || surahs !== this.cachedSurahs) {
      this.cachedLedger = ledger
      this.cachedSurahs = surahs
      this.cachedWords = verseWordCounts(surahs, (key: VerseKey) => ledger.verseWordCount(key))
    }
    return this.cachedWords
  }

  /** Coverage of the saved marks, or null until the word index has loaded. */
  report(surahs: readonly SurahSummary[], ledger: WordLedger | null): CoverageReport | null {
    const words = this.wordsPerVerse(surahs, ledger)
    if (words === null) return null
    return computeCoverage(surahs, words, this.marks)
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
