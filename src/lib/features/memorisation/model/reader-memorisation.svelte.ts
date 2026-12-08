import type { AyahMeta, SelectionRun, SurahSummary, VerseKey } from "../../../domain/schemas"
import type { WordLedger } from "../../mushaf/data/word-ledger"
import {
  type MarkGrade,
  type MemorisationMark,
  type MemorisationRepository,
  memorisationMarkKey,
} from "../data/memorisation-repository"
import { dueOnAfter, firstStage, stageAfter } from "./ladder"
import { type CoverageReport, computeCoverage, verseWordCounts } from "./memorisation-coverage"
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
    /** The days a whole revision cycle takes, so nothing waits longer. */
    private readonly cycle: () => number = () => Number.POSITIVE_INFINITY,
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

  /** Learn a run today, on the first rung of the ladder. */
  add(mark: SelectionRun): string | null {
    const stage = firstStage()
    try {
      this.marks = this.repository.add(
        mark,
        { stage, dueOn: dueOnAfter(this.today, stage, this.cycle()) },
        this.today,
      )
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

  /**
   * Record one check: how well the range was recalled, the rung it leaves and
   * the day it next wants checking.
   */
  check(mark: SelectionRun, grade: MarkGrade): string | null {
    const key = memorisationMarkKey(mark)
    const saved = this.marks.find((item) => memorisationMarkKey(item) === key)
    if (saved === undefined) return null
    const stage = stageAfter(saved.stage, grade)
    try {
      this.marks = this.repository.check(
        mark,
        {
          grade,
          stage,
          dueOn: dueOnAfter(this.today, stage, this.cycle()),
          lapse: grade === "needs-work",
        },
        this.today,
      )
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

  /**
   * Coverage of the saved marks, or null until the word index has loaded: by
   * surah, and by the page, juz and hizb the navigation list opens.
   */
  report(
    surahs: readonly SurahSummary[],
    ayahs: readonly AyahMeta[],
    ledger: WordLedger | null,
  ): CoverageReport | null {
    const words = this.wordsPerVerse(surahs, ledger)
    if (words === null) return null
    return computeCoverage(surahs, words, this.marks, ayahs)
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
