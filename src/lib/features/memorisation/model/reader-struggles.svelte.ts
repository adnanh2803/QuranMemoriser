/**
 * The spots the reader stumbles on, and the sitting that checks them.
 *
 * Marking is one toggle over a run: the selection dock hands the run, and every
 * word of it waits here until the reader checks it or drops it again. The queue
 * reads in mushaf order, so a checking sitting walks down the page the way the
 * reader reads.
 */
import type { SelectionRun } from "../../../domain/schemas"
import {
  type Struggle,
  type StruggleRepository,
  withinStruggle,
} from "../data/struggle-repository"
import { localDate } from "./plan-dates"

export class ReaderStruggles {
  words = $state<Struggle[]>([])

  constructor(
    private readonly repository: StruggleRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  /** Today, as the store dates a struggle. */
  get today(): string {
    return localDate(this.clock())
  }

  get count(): number {
    return this.words.length
  }

  /** Every struggle as the run a sitting recites, in mushaf order. */
  get runs(): SelectionRun[] {
    return this.words.map(({ start, end }) => ({ start, end }))
  }

  load(): string | null {
    try {
      this.words = this.repository.list()
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  /** Whether a saved struggle already holds this run. */
  has(run: SelectionRun): boolean {
    return this.words.some((item) => withinStruggle(item, run))
  }

  /** Keep the run as a spot to check; one already held changes nothing. */
  add(run: SelectionRun): string | null {
    try {
      this.words = this.repository.add(run, this.today)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }

  /** Drop the struggle that holds the run. */
  remove(run: SelectionRun): string | null {
    try {
      this.words = this.repository.remove(run)
      return null
    } catch (error) {
      return messageOf(error)
    }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
