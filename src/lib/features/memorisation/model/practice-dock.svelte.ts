/**
 * Where the review bar floats on the page, and whether it is folded away.
 *
 * The bar is dragged anywhere on the page, so it need not sit over the ayat being
 * recited, and folded into a small pill when the mushaf matters more than the
 * sitting. The spot is one preference per device, kept beside the reader's other
 * settings; until it is moved the bar keeps to the bottom edge, and the fold
 * lasts as long as the sitting does. Every place keeps it a margin in from the
 * page's edge, as the selection dock is kept: one clamp serves both.
 */
import { clampToPage, type DockBounds, type DockPosition } from "../../mushaf/model/dock-position"

const POSITION_KEY = "qm.practiceDock"

export class PracticeDock {
  /** Where the bar was left; null keeps it at the bottom edge. */
  position = $state<DockPosition | null>(savedPosition())
  /** Folded into a pill, so the mushaf shows under it. */
  folded = $state(false)

  /** Put the bar at `left`/`top`, kept fully on the page. */
  place(left: number, top: number, bounds: DockBounds): void {
    this.position = clampToPage(left, top, bounds)
  }

  /** Keep the place the bar is at for the next visit; a drag's moves do not. */
  commit(): void {
    if (this.position !== null) {
      localStorage.setItem(POSITION_KEY, JSON.stringify(this.position))
    }
  }

  /** Fold the bar away without ending the sitting. */
  fold(): void {
    this.folded = true
  }

  /** Show the bar's controls again. */
  unfold(): void {
    this.folded = false
  }
}

/** The saved place, or null when none was saved or it cannot be read. */
function savedPosition(): DockPosition | null {
  const raw = localStorage.getItem(POSITION_KEY)
  if (raw === null) return null
  try {
    const saved: unknown = JSON.parse(raw)
    if (typeof saved !== "object" || saved === null) return null
    const { left, top } = saved as { left?: unknown; top?: unknown }
    if (!Number.isFinite(left) || !Number.isFinite(top)) return null
    return { left: Number(left), top: Number(top) }
  } catch {
    return null
  }
}
