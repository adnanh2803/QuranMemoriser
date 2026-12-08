<!--
  The review bar's frame: it floats over the page rather than sitting on the
  bottom edge, its grip drags it to a freer spot, and its chevron folds it into a
  pill when the mushaf matters more than the sitting.

  The frame keeps the bar on the page as the bar changes height and the page
  changes size, so a drag never carries it off. The spot and the fold are one
  preference per device, kept in the dock model; what the sitting does stays
  with the bar rendered inside it.
-->
<script lang="ts">
import type { Snippet } from "svelte"
import type { DockBounds } from "../../mushaf/model/dock-position"
import { PracticeDock } from "../model/practice-dock.svelte"
import type { ReaderPractice } from "../model/reader-practice.svelte"

interface Props {
  practice: ReaderPractice
  /** A learning sitting shows the range and one Learned action, with no steps. */
  learning: boolean
  /** The current range in words: "Al-Fatihah 1:1–7". */
  label: string
  /** The reader stopped the sitting rather than finishing it. */
  onEnd: () => void
  /** The bar itself: its steps, the action for the step, and its footer. */
  children: Snippet
}

let { practice, learning, label, onEnd, children }: Props = $props()

const dock = new PracticeDock()
let dockElement = $state<HTMLElement | null>(null)
/** The finger and the bar as this drag began. */
let dragOrigin: {
  pointerId: number
  pointerX: number
  pointerY: number
  left: number
  top: number
} | null = null

const iconButton =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

// A new sitting opens the bar in full, so its first step is never hidden; folding
// is what the reader wants for this sitting, and the next one starts again.
$effect(() => {
  const queue = practice.queue
  if (queue.length > 0) dock.unfold()
})

/** The page and the bar, as a drag measures them to keep the bar inside. */
function dockBounds(): DockBounds | null {
  const element = dockElement
  if (!element) return null
  const rect = element.getBoundingClientRect()
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    dockWidth: rect.width,
    dockHeight: rect.height,
  }
}

function startDrag(event: PointerEvent): void {
  if (event.pointerType === "mouse" && event.button !== 0) return
  const element = dockElement
  const handle = event.currentTarget
  if (!element || !(handle instanceof HTMLElement)) return
  const rect = element.getBoundingClientRect()
  event.preventDefault()
  dragOrigin = {
    pointerId: event.pointerId,
    pointerX: event.clientX,
    pointerY: event.clientY,
    left: rect.left,
    top: rect.top,
  }
  handle.setPointerCapture(event.pointerId)
}

function moveDrag(event: PointerEvent): void {
  const origin = dragOrigin
  const bounds = dockBounds()
  if (origin === null || origin.pointerId !== event.pointerId || bounds === null) return
  dock.place(
    origin.left + event.clientX - origin.pointerX,
    origin.top + event.clientY - origin.pointerY,
    bounds,
  )
}

function finishDrag(event: PointerEvent): void {
  if (dragOrigin === null || dragOrigin.pointerId !== event.pointerId) return
  dragOrigin = null
  dock.commit()
  const handle = event.currentTarget
  if (handle instanceof HTMLElement && handle.hasPointerCapture(event.pointerId)) {
    handle.releasePointerCapture(event.pointerId)
  }
}

/** The arrow keys nudge the bar too, so it moves without a drag. */
function nudgeDock(event: KeyboardEvent): void {
  let horizontal = 0
  let vertical = 0
  if (event.key === "ArrowLeft") horizontal = -1
  else if (event.key === "ArrowRight") horizontal = 1
  else if (event.key === "ArrowUp") vertical = -1
  else if (event.key === "ArrowDown") vertical = 1
  else return

  event.preventDefault()
  event.stopPropagation()
  const bounds = dockBounds()
  const rect = dockElement?.getBoundingClientRect()
  if (bounds === null || rect === undefined) return
  const from = dock.position ?? { left: rect.left, top: rect.top }
  const step = event.shiftKey ? 48 : 16
  dock.place(from.left + horizontal * step, from.top + vertical * step, bounds)
  dock.commit()
}

/** Keep a moved bar on the page when it or the page changes size. */
function constrainDock(): void {
  const position = dock.position
  const bounds = dockBounds()
  if (position === null || bounds === null) return
  dock.place(position.left, position.top, bounds)
  dock.commit()
}

$effect(() => {
  const element = dockElement
  if (element === null) return
  const observer = new ResizeObserver(constrainDock)
  observer.observe(element)
  const frame = requestAnimationFrame(constrainDock)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
  }
})

// The bar covers the foot of the page, so each range is first brought to the top
// of the sheet, where the sitting's own words cannot sit behind it.
$effect(() => {
  const start = practice.current?.start
  if (!start) return
  requestAnimationFrame(() => {
    document
      .querySelector(`.m-word[data-s="${start.surah}"][data-a="${start.ayah}"]`)
      ?.scrollIntoView({ block: "start" })
  })
})
</script>

<svelte:window onresize={constrainDock} />

{#if !dock.folded}
  <section
    bind:this={dockElement}
    aria-label="Review practice"
    class="fixed z-20 flex w-[calc(100%-1rem)] flex-col gap-2 rounded-xl border border-hairline bg-surface-raised px-3 py-2.5 shadow-lg"
    style:left={dock.position ? `${dock.position.left}px` : "50%"}
    style:top={dock.position ? `${dock.position.top}px` : undefined}
    style:bottom={dock.position ? "auto" : "max(0.25rem,env(safe-area-inset-bottom))"}
    style:transform={dock.position ? "none" : "translateX(-50%)"}
  >
    <header class="flex min-w-0 items-center gap-2">
      <button
        type="button"
        class="flex h-9 w-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-ink-muted/70 transition hover:bg-accent-soft hover:text-ink active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        aria-label="Move review bar: drag it, or use the arrow keys, with Shift for larger moves"
        title="Drag to move; use arrow keys to nudge"
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
        onpointerdown={startDrag}
        onpointermove={moveDrag}
        onpointerup={finishDrag}
        onpointercancel={finishDrag}
        onlostpointercapture={finishDrag}
        onkeydown={nudgeDock}
      >
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor" aria-hidden="true">
          <circle cx="5" cy="3" r="1"></circle>
          <circle cx="9" cy="3" r="1"></circle>
          <circle cx="13" cy="3" r="1"></circle>
          <circle cx="5" cy="9" r="1"></circle>
          <circle cx="9" cy="9" r="1"></circle>
          <circle cx="13" cy="9" r="1"></circle>
        </svg>
      </button>
      <span
        class="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold tracking-wide text-accent uppercase"
        >{learning ? "Hifz" : "Review"} {practice.position}/{practice.size}</span
      >
      {#if practice.stage !== "repeat"}
        <span class="shrink-0 text-xs font-semibold tabular-nums text-accent" aria-label="Recitations counted">
          {practice.repeats}/{practice.target} recited
        </span>
      {/if}
      <button
        type="button"
        class="{iconButton} ml-auto"
        onclick={onEnd}
        aria-label="End review"
        title="End review"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="m7 7 10 10M17 7 7 17"></path>
        </svg>
      </button>
      <button
        type="button"
        class={iconButton}
        onclick={() => dock.fold()}
        aria-label="Fold the review bar away"
        title="Fold the review bar away"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6"></path>
        </svg>
      </button>
    </header>

    <p class="min-w-0 truncate text-sm font-semibold" title={label}>{label}</p>

    {@render children()}
  </section>
{:else}
  <!-- Folded away: a pill keeps the sitting's place without covering the page. -->
  <button
    type="button"
    class="fixed z-20 inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-raised/95 px-3 py-2 text-xs font-semibold shadow-lg backdrop-blur-md transition hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    style:left={dock.position ? `${dock.position.left}px` : "50%"}
    style:top={dock.position ? `${dock.position.top}px` : undefined}
    style:bottom={dock.position ? "auto" : "max(0.25rem,env(safe-area-inset-bottom))"}
    style:transform={dock.position ? "none" : "translateX(-50%)"}
    onclick={() => dock.unfold()}
    aria-label="Show the review bar"
    title="Show the review bar"
  >
    <span
      class="shrink-0 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] whitespace-nowrap text-accent uppercase"
      >{learning ? "Learn" : "Review"} {practice.position}/{practice.size}</span
    >
    <span class="min-w-0 max-w-[45vw] truncate text-[11px] font-medium text-ink-muted">{label}</span>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="m6 15 6-6 6 6"></path>
    </svg>
  </button>
{/if}
