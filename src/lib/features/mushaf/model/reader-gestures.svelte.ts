/**
 * The reader's pointer and keyboard gestures: the window hears the swipe, so a
 * drag anywhere on screen turns the page while a control keeps its own drag. Arrow
 * keys and Home/End jump, and the short window after a swipe keeps a tap from
 * counting as a selection.
 *
 * The component supplies what a gesture does; this keeps the decisions — when a
 * swipe is a turn, when a key is a page move — in one testable place.
 */
import { keyTurn, swipeTurn } from "./reader-navigation.svelte"

export interface GestureTarget {
  /** The ayah list is showing, where a swipe scrolls rather than turns. */
  isList: () => boolean
  /** A dialog owns the screen, so a swipe must not turn the page behind it. */
  isBlocked: () => boolean
  reveal: () => void
  /** Reading activity, for the idle timer. */
  touch: () => void
  turn: (by: number) => void
  showPage: (page: number) => void
  pageCount: number
}

/** Any element that takes the horizontal drag itself, not the page turn. */
const CONTROL_SELECTOR =
  'button, a, input, textarea, select, summary, [role="button"], [role="slider"]'

/**
 * Whether a swipe started on a control that owns the drag: a button, a field or a
 * slider. Anywhere else — the printed page, the toolbar band, the player bar — a
 * horizontal drag turns the page. The target is any element, so a test can hand in
 * a stand-in with `closest`.
 */
export function startsOnControl(target: EventTarget | null): boolean {
  const element = target as { closest?: (selector: string) => unknown } | null
  if (typeof element?.closest !== "function") return false
  return element.closest(CONTROL_SELECTOR) !== null
}

export interface ReaderGestures {
  /** True just after a swipe, when a tap must not start a selection. */
  readonly suppressed: boolean
  pointerDown: (event: PointerEvent) => void
  pointerUp: (event: PointerEvent) => void
  cancel: () => void
  /** Keyboard navigation; `blocked` while a dialog owns the screen. */
  keydown: (event: KeyboardEvent, blocked: boolean) => void
}

export function createReaderGestures(target: GestureTarget): ReaderGestures {
  let origin: { x: number; y: number } | null = null
  let suppressUntil = 0

  return {
    get suppressed() {
      return Date.now() < suppressUntil
    },

    pointerDown(event) {
      if (target.isList() || target.isBlocked()) return
      if (event.pointerType === "mouse" && event.button !== 0) return
      if (startsOnControl(event.target)) return
      target.touch()
      origin = { x: event.clientX, y: event.clientY }
    },

    pointerUp(event) {
      const from = origin
      origin = null
      if (from === null) return
      const by = swipeTurn(from, event, target.isList())
      if (by === null) return
      suppressUntil = Date.now() + 350
      target.turn(by)
    },

    cancel() {
      origin = null
    },

    keydown(event, blocked) {
      if (blocked) return
      const element = event.target as HTMLElement | null
      if (
        element &&
        (element.tagName === "INPUT" ||
          element.tagName === "TEXTAREA" ||
          element.tagName === "SELECT")
      ) {
        return
      }
      target.reveal()
      // The mushaf turns like the print: forward is to the left. Long jumps are
      // instant — animating across hundreds of sheets is a slow blur.
      const action = keyTurn(event)
      if (action === null) return
      event.preventDefault()
      if (action === "first") target.showPage(1)
      else if (action === "last") target.showPage(target.pageCount)
      else target.turn(action)
    },
  }
}
