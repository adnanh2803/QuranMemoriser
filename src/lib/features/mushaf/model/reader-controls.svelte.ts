/**
 * Auto-hiding reader controls.
 *
 * The toolbar band floats over the page, so the whole window's height goes to the
 * mushaf. Reading activity resets the idle timer; toolbar activity, a key press
 * or a pointer over the band reveals the controls again.
 */

const HIDE_MS = 2600
/** Height of the floating band: a pointer above this brings the controls up. */
const REVEAL_PX = 56

export interface ReaderControls {
  /** How far down the page the floating band reaches, in px. */
  readonly revealZone: number
  readonly visible: boolean
  reveal(): void
  touch(): void
  syncBlocked(blocked: boolean): void
  stop(): void
}

export function createReaderControls(isBlocked: () => boolean): ReaderControls {
  let visible = $state(true)
  let timer: ReturnType<typeof setTimeout> | null = null

  function clearTimer(): void {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function scheduleHide(): void {
    clearTimer()
    timer = setTimeout(() => {
      visible = false
      timer = null
    }, HIDE_MS)
  }

  return {
    revealZone: REVEAL_PX,
    get visible() {
      return visible
    },
    reveal() {
      visible = true
      if (!isBlocked()) scheduleHide()
    },
    touch() {
      if (visible) scheduleHide()
    },
    syncBlocked(blocked) {
      if (blocked) {
        clearTimer()
        visible = true
        return
      }
      scheduleHide()
    },
    stop: clearTimer,
  }
}
