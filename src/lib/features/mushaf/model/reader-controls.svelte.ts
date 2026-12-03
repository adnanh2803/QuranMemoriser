/**
 * Auto-hiding reader controls.
 *
 * The toolbar band stays reserved, so hiding its buttons never reflows the mushaf.
 * Reading activity resets the idle timer; toolbar activity or a key press reveals them.
 */

const HIDE_MS = 2600

export interface ReaderControls {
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
