import { describe, expect, it } from "vitest"
import {
  createReaderGestures,
  startsOnControl,
} from "../../src/lib/features/mushaf/model/reader-gestures.svelte"

/** A pointer event carrying only what the gesture reads. */
function pointer(x: number, y: number, target?: unknown): PointerEvent {
  return { pointerType: "touch", button: 0, clientX: x, clientY: y, target } as PointerEvent
}

/** Element stand-ins: `closest` answers for a control and for the page. */
const page = { closest: () => null }
const control = { closest: (selector: string) => (/button|input/.test(selector) ? {} : null) }

describe("startsOnControl", () => {
  it("leaves the page, a printed word and the band to the swipe", () => {
    expect(startsOnControl(page)).toBe(false)
    expect(startsOnControl({ closest: () => null })).toBe(false)
    expect(startsOnControl(null)).toBe(false)
  })

  it("keeps a swipe that starts on a control with the control", () => {
    expect(startsOnControl(control)).toBe(true)
  })
})

describe("createReaderGestures", () => {
  function reader(overrides: { isList?: boolean; isBlocked?: boolean } = {}) {
    const calls = { touched: 0, turned: [] as number[] }
    const gestures = createReaderGestures({
      isList: () => overrides.isList ?? false,
      isBlocked: () => overrides.isBlocked ?? false,
      reveal: () => {},
      touch: () => {
        calls.touched += 1
      },
      turn: (by) => calls.turned.push(by),
      showPage: () => {},
      pageCount: 604,
    })
    return { gestures, calls }
  }

  it("turns the page once for a swipe across the screen", () => {
    const { gestures, calls } = reader()
    gestures.pointerDown(pointer(100, 300, page))
    expect(calls.touched).toBe(1)
    gestures.pointerUp(pointer(240, 300))
    expect(calls.turned).toEqual([1])
    expect(gestures.suppressed).toBe(true)
  })

  it("leaves a tap and a short drag to the selection", () => {
    const { gestures, calls } = reader()
    gestures.pointerDown(pointer(100, 300, page))
    gestures.pointerUp(pointer(130, 300))
    gestures.pointerDown(pointer(100, 300, page))
    gestures.pointerUp(pointer(100, 340))
    expect(calls.turned).toEqual([])
  })

  it("turns nothing while a dialog owns the screen", () => {
    const { gestures, calls } = reader({ isBlocked: true })
    gestures.pointerDown(pointer(100, 300, page))
    gestures.pointerUp(pointer(240, 300))
    expect(calls.touched).toBe(0)
    expect(calls.turned).toEqual([])
  })

  it("leaves a drag that starts on a control to the control", () => {
    const { gestures, calls } = reader()
    gestures.pointerDown(pointer(100, 300, control))
    gestures.pointerUp(pointer(240, 300))
    expect(calls.touched).toBe(0)
    expect(calls.turned).toEqual([])
  })

  it("turns nothing while the ayah list is showing", () => {
    const { gestures, calls } = reader({ isList: true })
    gestures.pointerDown(pointer(100, 300, page))
    gestures.pointerUp(pointer(240, 300))
    expect(calls.turned).toEqual([])
  })
})
