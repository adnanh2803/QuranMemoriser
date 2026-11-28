/**
 * Page navigation for the reader: turns, jump targets, and page lookup.
 *
 * The component supplies the data it needs through getters, so the same rules
 * can be exercised without mounting the reader.
 */
import type { MushafMeta, SurahSummary } from "../../../domain/schemas"
import { clampPage, LAST_PAGE_KEY, restorePage } from "./reader-page"

export interface NavigationSources {
  surahs: () => readonly SurahSummary[]
  meta: () => MushafMeta | null
  /** Close menus and list view whenever the printed page changes. */
  onNavigate?: () => void
}

export class ReaderNavigation {
  current = $state(restorePage())
  turnDirection = $state(1)

  constructor(private readonly sources: NavigationSources) {}

  showPage(page: number): void {
    const target = clampPage(page)
    if (target !== this.current) this.turnDirection = turnDirectionFor(this.current, target)
    this.current = target
    localStorage.setItem(LAST_PAGE_KEY, String(target))
    this.sources.onNavigate?.()
  }

  /** Change page without closing list view (tapping a result stays in the list). */
  setCurrent(page: number): void {
    this.current = clampPage(page)
    localStorage.setItem(LAST_PAGE_KEY, String(this.current))
  }

  turn(by: number): void {
    this.showPage(this.current + by)
  }

  goToSurah(surah: number): boolean {
    const entry = this.sources.surahs().find((item) => item.surah === surah)
    if (!entry) return false
    this.showPage(entry.firstPage)
    return true
  }

  goToJuz(juzNumber: number): boolean {
    const page = this.sources.meta()?.juzPages[juzNumber - 1]
    if (page === undefined) return false
    this.showPage(page)
    return true
  }
}

/** Direction of the slide for a page change: forward turns left. */
export function turnDirectionFor(from: number, to: number): number {
  return to > from ? -1 : 1
}

/** Which way a keyboard navigation key moves the page, if at all. */
export function keyTurn(event: KeyboardEvent): number | "first" | "last" | null {
  if (event.key === "ArrowLeft" || event.key === "PageDown") return 1
  if (event.key === "ArrowRight" || event.key === "PageUp") return -1
  if (event.key === "Home") return "first"
  if (event.key === "End") return "last"
  return null
}

/** A completed horizontal swipe returns the number of pages to turn. */
export function swipeTurn(
  origin: { x: number; y: number },
  event: PointerEvent,
  listView: boolean,
): number | null {
  if (listView) return null
  const deltaX = event.clientX - origin.x
  const deltaY = event.clientY - origin.y
  if (Math.abs(deltaX) < 56 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return null
  return deltaX > 0 ? 1 : -1
}
