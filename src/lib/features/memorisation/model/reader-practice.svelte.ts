/**
 * One sitting of review: a queue of learned runs, the current one veiled on the
 * sheet, and the reader's verdict on each.
 *
 * The engine owns only the queue, the veil and the step the reader is on. Bringing
 * a range on screen and recording a grade belong to the reader, so they arrive as
 * hooks and the session needs no browser APIs of its own.
 */
import type { MarkStatus, MemorisationMark } from "../data/memorisation-repository"

/** Whether the range's recitation plays while its words are hidden. */
const RECITE_KEY = "qm.practiceRecite"

export interface PracticeHooks {
  /** Bring a range on screen and, with recitation on, start its audio. */
  onFocus: (mark: MemorisationMark) => void
  /** The reader graded a range; the store and the log are written here. */
  onGrade: (mark: MemorisationMark, status: MarkStatus) => void
  /** The sitting ended — the last range done, or the reader stopped it. */
  onEnd: () => void
}

export class ReaderPractice {
  queue = $state<MemorisationMark[]>([])
  index = $state(0)
  /** True once the reader asked to see the range; the next range veils again. */
  revealed = $state(false)
  /** The reciter has been heard for this range, so a listen-first flow moves on. */
  listened = $state(false)
  recite = $state(localStorage.getItem(RECITE_KEY) === "true")

  constructor(private readonly hooks: PracticeHooks) {}

  get active(): boolean {
    return this.queue.length > 0 && this.index < this.queue.length
  }

  get current(): MemorisationMark | null {
    return this.active ? (this.queue[this.index] ?? null) : null
  }

  /** The run the sheet hides: the current range until it is revealed. */
  get veiled(): MemorisationMark | null {
    return this.revealed ? null : this.current
  }

  get position(): number {
    return this.active ? this.index + 1 : 0
  }

  get size(): number {
    return this.queue.length
  }

  /** Begin a sitting over these ranges; the first one comes on screen. */
  start(queue: MemorisationMark[]): void {
    if (queue.length === 0) return
    this.queue = [...queue]
    this.index = 0
    this.revealed = false
    this.listened = false
    this.focus()
  }

  reveal(): void {
    this.revealed = true
  }

  /** The reciter finished the range; a listen-first flow moves on to reciting. */
  markListened(): void {
    this.listened = true
  }

  /** Record the verdict on the current range and move to the next one. */
  grade(status: MarkStatus): void {
    const mark = this.current
    if (mark === null) return
    this.hooks.onGrade(mark, status)
    this.advance()
  }

  /** Leave the current range alone and move on. */
  skip(): void {
    this.advance()
  }

  end(): void {
    if (!this.active && this.queue.length === 0) return
    this.queue = []
    this.index = 0
    this.revealed = false
    this.listened = false
    this.hooks.onEnd()
  }

  /** Turn the range's recitation on or off, remembered for the next sitting. */
  setRecite(recite: boolean): void {
    this.recite = recite
    localStorage.setItem(RECITE_KEY, String(recite))
    // Turning it on mid-range starts the recitation without hiding the words.
    if (recite) this.focus()
  }

  private advance(): void {
    const next = this.index + 1
    if (next >= this.queue.length) {
      this.end()
      return
    }
    this.index = next
    this.revealed = false
    this.listened = false
    this.focus()
  }

  private focus(): void {
    const mark = this.current
    if (mark !== null) this.hooks.onFocus(mark)
  }
}
