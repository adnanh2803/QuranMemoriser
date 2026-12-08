/**
 * Where a floating dock sits on the page, and how a drag keeps it there.
 *
 * The review bar and the selection dock are both dragged by their grip anywhere
 * on the page, and neither may be carried off it: every place keeps a margin in
 * from the edges. When the page is smaller than the dock and both margins, the
 * margin itself is the bound that wins.
 */
/** The gap between a dock and the page's edge, in pixels. */
export const DOCK_MARGIN = 8

/** A place on the page, in pixels from its top-left corner. */
export interface DockPosition {
  left: number
  top: number
}

/** The page and the dock, as a drag measures them to keep the dock inside. */
export interface DockBounds {
  width: number
  height: number
  dockWidth: number
  dockHeight: number
}

/** Keep a place fully on the page, a margin in from every edge. */
export function clampToPage(left: number, top: number, bounds: DockBounds): DockPosition {
  return {
    left: clamp(left, DOCK_MARGIN, bounds.width - bounds.dockWidth - DOCK_MARGIN),
    top: clamp(top, DOCK_MARGIN, bounds.height - bounds.dockHeight - DOCK_MARGIN),
  }
}

/** Inside both limits; when the page is too small for them, the margin wins. */
function clamp(value: number, min: number, max: number): number {
  return Math.round(Math.min(Math.max(value, min), Math.max(min, max)))
}
