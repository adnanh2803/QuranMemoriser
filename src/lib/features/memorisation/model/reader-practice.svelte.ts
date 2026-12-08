/**
 * One sitting of review: a queue of learned runs, the step the reader is on, and
 * their verdict on each.
 *
 * The engine owns only the queue, the step and the repeat count. Bringing a range
 * on screen, recording the reader's voice and grading belong to the reader, so
 * they arrive as hooks and the session needs no browser APIs of its own.
 */
import type { SelectionRun } from "../../../domain/schemas"
import type { MarkGrade } from "../data/memorisation-repository"

/** Whether the range's recitation plays while its words are hidden. */
const RECITE_KEY = "qm.practiceRecite"

export type PracticeStage = "blur" | "repeat" | "record" | "compare"

/** What a finished sitting did: each grade's count, and what it learned. */
export interface PracticeSummary {
  checked: Record<MarkGrade, number>
  learned: number
}

export interface PracticeHooks {
  /** Bring a range on screen and, with recitation on, start its audio. */
  onFocus: (run: SelectionRun) => void
  /** The sitting moves to another range: the take goes with the one it was on. */
  onLeave: () => void
  /** The reader graded a range; the store and the log are written here. */
  onGrade: (run: SelectionRun, grade: MarkGrade) => void
  /** A range was just learned in a learning sitting, and counts for the day. */
  onLearn: (run: SelectionRun) => void
  /** The sitting ended — the last range done, or the reader stopped it. */
  onEnd: () => void
}

export class ReaderPractice {
  /** The sitting's ranges: saved marks in a review, one new portion in a hifz sitting. */
  queue = $state<SelectionRun[]>([])
  index = $state(0)
  /** The step of the sitting; a range is looked at before it is recited. */
  stage = $state<PracticeStage>("blur")
  /** How many times the range has been recited in the repeat step. */
  repeats = $state(0)
  /** How many times the plan asks the range to be recited. */
  target = $state(0)
  recite = $state(localStorage.getItem(RECITE_KEY) === "true")
  /** A sitting over a portion being learned, rather than revised. */
  mode = $state<"review" | "learn">("review")
  /** What the finished sitting graded; null while one is running. */
  summary = $state<PracticeSummary | null>(null)

  constructor(private readonly hooks: PracticeHooks) {}

  get active(): boolean {
    return this.queue.length > 0 && this.index < this.queue.length
  }

  get current(): SelectionRun | null {
    return this.active ? (this.queue[this.index] ?? null) : null
  }

  /** The run the sheet hides: the current range while it is being recorded. */
  get veiled(): SelectionRun | null {
    return this.mode === "review" && this.stage === "record" ? this.current : null
  }

  get position(): number {
    return this.active ? this.index + 1 : 0
  }

  get size(): number {
    return this.queue.length
  }

  /** Begin a sitting over these ranges; the first one comes on screen blurred. */
  start(queue: readonly SelectionRun[], target: number): void {
    if (queue.length === 0) return
    this.queue = [...queue]
    this.index = 0
    this.stage = "blur"
    this.repeats = 0
    this.target = Math.max(1, Math.trunc(target))
    this.summary = null
    this.mode = "review"
    this.focus()
  }

  /**
   * Learn a portion as a hifz sitting: it is looked at, recited the plan's number
   * of times, recorded, compared, and then saved as learned with one tap.
   */
  startLearn(run: SelectionRun, target: number): void {
    this.queue = [run]
    this.index = 0
    this.stage = "blur"
    this.repeats = 0
    this.target = Math.max(1, Math.trunc(target))
    this.summary = null
    this.mode = "learn"
    this.focus()
  }

  /** The range has been looked at: recite it before it is hidden. */
  beginRepeat(): void {
    if (this.stage !== "blur") return
    this.stage = "repeat"
    this.repeats = 0
  }

  /** Count one recitation; the last one hides the range and starts recording. */
  reciteOnce(): void {
    if (this.stage !== "repeat") return
    this.repeats += 1
    if (this.repeats >= this.target) this.toRecord()
  }

  /** Hide the range so the reader can record it from memory. */
  toRecord(): void {
    if (this.stage !== "repeat" && this.stage !== "record") return
    this.stage = "record"
  }

  /** Bring the blurred range back beside the reader's own recitation. */
  toCompare(): void {
    if (this.stage !== "record") return
    this.stage = "compare"
  }

  /** Step back: comparing returns to recording, and recording to repeating. */
  back(): void {
    if (!this.active) return
    if (this.stage === "compare") {
      this.stage = "record"
      return
    }
    if (this.stage === "record") {
      this.stage = "repeat"
      this.repeats = 0
    }
  }

  /** Record the verdict on the current range and move to the next one. */
  grade(grade: MarkGrade): void {
    const mark = this.current
    if (mark === null || this.stage !== "compare") return
    this.hooks.onGrade(mark, grade)
    const summary = this.summary ?? emptySummary()
    summary.checked[grade] += 1
    this.summary = summary
    this.advance()
  }

  /** Leave the current range alone and move on. */
  skip(): void {
    this.advance()
  }

  /** Leave the sitting: the reader stopped it, so nothing is left to show. */
  end(): void {
    if (!this.active && this.queue.length === 0) return
    this.summary = null
    this.finish()
  }

  /** Dismiss the finished sitting's summary. */
  clearSummary(): void {
    this.summary = null
  }

  /** The portion was recited: save it as learned and leave the sitting. */
  learn(): void {
    const mark = this.current
    if (mark === null || this.mode !== "learn") return
    this.hooks.onLearn(mark)
    this.summary = { ...emptySummary(), learned: 1 }
    this.finish()
  }

  /** Close the sitting, keeping what it graded for the summary. */
  private finish(): void {
    this.queue = []
    this.index = 0
    this.stage = "blur"
    this.repeats = 0
    this.hooks.onEnd()
  }

  /** Turn the reciter on or off in the blur step, remembered per device. */
  setRecite(recite: boolean): void {
    this.recite = recite
    localStorage.setItem(RECITE_KEY, String(recite))
    // Turning it on mid-range starts the reciter without hiding the words.
    if (recite && this.stage === "blur") this.focus()
  }

  private advance(): void {
    // The take goes with the range it was made on.
    this.hooks.onLeave()
    const next = this.index + 1
    if (next >= this.queue.length) {
      this.finish()
      return
    }
    this.index = next
    this.stage = "blur"
    this.repeats = 0
    this.focus()
  }

  private focus(): void {
    const mark = this.current
    if (mark !== null) this.hooks.onFocus(mark)
  }
}

/** A sitting that has not graded anything yet. */
function emptySummary(): PracticeSummary {
  return { checked: { "needs-work": 0, good: 0, solid: 0 }, learned: 0 }
}
