/**
 * Where the selection dock floats while ayahs are selected, and how it is moved.
 *
 * The dock is dragged by its grip, or nudged with the arrow keys, with Shift for
 * larger steps; every place keeps it a margin in from the page's edge, as the
 * review bar is kept. The page and the dock are measured by the component that
 * owns them, so this needs no DOM of its own but the pointer it is handed.
 */
import { clampToPage, type DockPosition } from "./dock-position"

/** How far one arrow key moves the dock, and how far with Shift. */
const NUDGE = 16
const NUDGE_FAR = 48

/** How the sitting measures the dock and the page it sits on. */
export interface SelectionDockDeps {
  /** The dock's place and size on screen; null before it is mounted. */
  rect: () => DOMRect | null
  /** The page's size in pixels, which a drag keeps the dock inside. */
  page: () => { width: number; height: number }
}

export class SelectionDock {
  /** Where the dock was dragged; null keeps it at the bottom edge. */
  position = $state<DockPosition | null>(null)
  private drag: {
    pointerId: number
    pointerX: number
    pointerY: number
    left: number
    top: number
  } | null = null

  constructor(private readonly deps: SelectionDockDeps) {}

  /** Take hold of the grip: the dock follows the pointer from where it sits. */
  startDrag(event: PointerEvent): void {
    if (event.pointerType === "mouse" && event.button !== 0) return
    const rect = this.deps.rect()
    const handle = event.currentTarget
    if (!rect || !(handle instanceof HTMLElement)) return
    event.preventDefault()
    this.drag = {
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      left: rect.left,
      top: rect.top,
    }
    handle.setPointerCapture(event.pointerId)
  }

  /** Follow the pointer, a margin in from the page's edge. */
  moveDrag(event: PointerEvent): void {
    const drag = this.drag
    if (drag === null || drag.pointerId !== event.pointerId) return
    const next = this.keepOnPage(
      drag.left + event.clientX - drag.pointerX,
      drag.top + event.clientY - drag.pointerY,
    )
    if (next !== null) this.position = next
  }

  /** Let go, and hand the pointer back from the grip. */
  finishDrag(event: PointerEvent): void {
    const drag = this.drag
    if (drag === null || drag.pointerId !== event.pointerId) return
    this.drag = null
    const handle = event.currentTarget
    if (handle instanceof HTMLElement && handle.hasPointerCapture(event.pointerId)) {
      handle.releasePointerCapture(event.pointerId)
    }
  }

  /** Move the dock with the arrow keys, a longer step with Shift. */
  nudge(event: KeyboardEvent): void {
    let horizontal = 0
    let vertical = 0
    if (event.key === "ArrowLeft") horizontal = -1
    else if (event.key === "ArrowRight") horizontal = 1
    else if (event.key === "ArrowUp") vertical = -1
    else if (event.key === "ArrowDown") vertical = 1
    else return

    event.preventDefault()
    event.stopPropagation()
    const rect = this.deps.rect()
    if (!rect) return
    const step = event.shiftKey ? NUDGE_FAR : NUDGE
    const next = this.keepOnPage(
      (this.position?.left ?? rect.left) + horizontal * step,
      (this.position?.top ?? rect.top) + vertical * step,
    )
    if (next !== null) this.position = next
  }

  /** Keep the dock on the page after the page or the dock changes size. */
  constrain(): void {
    const position = this.position
    if (position === null) return
    const next = this.keepOnPage(position.left, position.top)
    if (next === null) return
    if (next.left !== position.left || next.top !== position.top) this.position = next
  }

  /** The place a drag would leave, kept on the page; null before it is measured. */
  private keepOnPage(left: number, top: number): DockPosition | null {
    const rect = this.deps.rect()
    if (rect === null) return null
    const page = this.deps.page()
    return clampToPage(left, top, {
      width: page.width,
      height: page.height,
      dockWidth: rect.width,
      dockHeight: rect.height,
    })
  }
}
