/**
 * Auto-hiding reader chrome.
 *
 * The controls float over the page, so hiding them must not reflow the mushaf.
 * Reading activity keeps them up; after a pause they step aside, and a pointer
 * near the top of the page (or any key press) brings them back.
 */

const HIDE_MS = 2600
const REVEAL_PX = 64

export interface ReaderControls {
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
