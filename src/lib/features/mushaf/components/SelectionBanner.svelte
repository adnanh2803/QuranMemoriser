<!--
  The selection banner: a movable overlay for the current selection and its actions.
  It only exists while ayahs are selected.
-->
<script lang="ts">
import { parseVerseKey, type VerseKey } from "../../../domain/schemas"
import type { AudioPlayer } from "../../audio/model/player.svelte"
import {
  buildSelectionPlaylist,
  selectionPlaybackLabel,
} from "../../audio/model/selection-playback"
import type { BookmarkRepository, WordRangeBookmark } from "../data/bookmark-repository"
import type { CommandContext, MushafRepository } from "../data/mushaf-repository"
import type { ReaderMemorisation } from "../../memorisation/model/reader-memorisation.svelte"
import type { SelectionEngine, SelectionRun } from "../model/selection.svelte"

interface Props {
  selection: SelectionEngine
  repository: MushafRepository
  bookmarks: BookmarkRepository
  player: AudioPlayer
  /** The learned runs the selection can be marked into, or removed from. */
  memorisation: ReaderMemorisation
  /** The selection commands' context, resolved once playback starts. */
  context: Promise<CommandContext>
  /** Tells the reader a selection playlist was intentionally started. */
  onPlay: () => void
  onBookmarks: (keys: VerseKey[]) => void
  onWordBookmarks: (ranges: WordRangeBookmark[]) => void
  /** A run was just marked learned, so the day's plan can count it. */
  onLearned: (run: SelectionRun) => void
  /** Revise the learned ranges from this selection onward, veiled on the page. */
  onPractise: () => void
}

let {
  selection,
  repository,
  bookmarks,
  player,
  memorisation,
  context,
  onPlay,
  onBookmarks,
  onWordBookmarks,
  onLearned,
  onPractise,
}: Props = $props()

let copied = $state<string | null>(null)
let toastTimer: ReturnType<typeof setTimeout> | null = null
let moreOpen = $state(false)
let dockElement = $state<HTMLElement | null>(null)
let dockPosition = $state<{ left: number; top: number } | null>(null)
let dragOrigin: {
  pointerId: number
  pointerX: number
  pointerY: number
  left: number
  top: number
} | null = null

const count = $derived(selection.size)
const pending = $derived(selection.pending)
/** The current run, or null while a start is only marked. */
const run = $derived(selection.run)
const learned = $derived(run !== null && memorisation.has(run))
/** The marked start's hint: where the range begins, and what comes next. */
const pendingLabel = $derived(
  pending ? `${pending.surah}:${pending.ayah} · word ${pending.word} — tap the end` : "",
)
const selectionLabel = $derived(selectionPlaybackLabel(selection))

function flash(message: string): void {
  moreOpen = false
  copied = message
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (copied = null), 2200)
}

async function copySelected(): Promise<void> {
  const keys = selection.verseKeys()
  if (keys.length === 0) return
  const [ayahs, surahs] = await Promise.all([repository.ayahs(), repository.surahs()])
  const byKey = new Map<string, string>()
  for (const ayah of ayahs) {
    byKey.set(`${ayah.surah}:${ayah.ayah}`, ayah.text)
  }
  const lines: string[] = []
  let openSurah = 0
  for (const key of keys) {
    const parsed = parseVerseKey(key)
    if (!parsed) continue
    const [surah, ayah] = parsed
    const summary = surahs.find((s) => s.surah === surah)
    if (summary && summary.surah !== openSurah) {
      openSurah = summary.surah
      lines.push(`— ${summary.name} (Surah ${summary.surah}) —`)
    }
    const text = byKey.get(key)
    if (text) lines.push(`${surah}:${ayah} ${text}`)
  }
  const copiedText = lines.join("\n")
  if (await writeClipboard(copiedText)) {
    flash(`Copied ${keys.length} ${keys.length === 1 ? "verse" : "verses"}`)
  } else {
    flash("Copy failed")
  }
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Clipboard API unavailable (permissions or insecure context): fall back
    // to a transient textarea and the legacy command.
    const textarea = document.createElement("textarea")
    textarea.value = text
    textarea.style.position = "fixed"
    textarea.style.opacity = "0"
    document.body.appendChild(textarea)
    textarea.select()
    let ok = false
    try {
      ok = document.execCommand("copy")
    } catch {
      ok = false
    }
    textarea.remove()
    return ok
  }
}

function clearSelection(): void {
  moreOpen = false
  selection.clear()
}

/** Play the selection's verses, verse by verse. */
async function playSelected(): Promise<void> {
  onPlay()
  try {
    const result = await buildSelectionPlaylist(context, selection, player.reciterId)
    if (result === null) return
    if (!result.ok) {
      flash(result.error)
      return
    }
    player.play(result.tracks, { kind: "selection", label: result.label })
  } catch (error) {
    flash(error instanceof Error ? error.message : "Could not prepare recitation")
  }
}

function bookmarkSelected(): void {
  const keys = selection.verseKeys()
  try {
    if (!selection.wholeVerses && selection.run) {
      onWordBookmarks(bookmarks.addWordRange(selection.run))
      flash(`Bookmarked ${selection.size} ${selection.size === 1 ? "word" : "words"}`)
      return
    }
    onBookmarks(bookmarks.add(keys))
    flash(`Bookmarked ${keys.length} ${keys.length === 1 ? "verse" : "verses"}`)
  } catch (error) {
    flash(error instanceof Error ? error.message : String(error))
  }
}

/** Mark the run as learned, or drop the identical saved mark again. */
function toggleLearned(): void {
  const current = selection.run
  if (current === null) return
  if (memorisation.has(current)) {
    const error = memorisation.remove(current)
    flash(error ?? "Removed from memorisation")
    return
  }
  const error = memorisation.add(current)
  if (error !== null) {
    flash(error)
    return
  }
  onLearned(current)
  const amount = selection.wholeVerses
    ? `${selection.verseCount} ${selection.verseCount === 1 ? "verse" : "verses"}`
    : `${selection.size} ${selection.size === 1 ? "word" : "words"}`
  flash(`Marked ${amount} as learned`)
}

function clampPosition(left: number, top: number): { left: number; top: number } | null {
  if (!dockElement) return null
  const { width, height } = dockElement.getBoundingClientRect()
  const margin = 8
  return {
    left: Math.min(Math.max(left, margin), Math.max(margin, window.innerWidth - width - margin)),
    top: Math.min(Math.max(top, margin), Math.max(margin, window.innerHeight - height - margin)),
  }
}

function constrainDock(): void {
  if (!dockPosition) return
  const next = clampPosition(dockPosition.left, dockPosition.top)
  if (next && (next.left !== dockPosition.left || next.top !== dockPosition.top)) {
    dockPosition = next
  }
}

function startDrag(event: PointerEvent): void {
  if (event.pointerType === "mouse" && event.button !== 0) return
  const rect = dockElement?.getBoundingClientRect()
  const handle = event.currentTarget
  if (!rect || !(handle instanceof HTMLElement)) return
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
  if (!dragOrigin || dragOrigin.pointerId !== event.pointerId) return
  const next = clampPosition(
    dragOrigin.left + event.clientX - dragOrigin.pointerX,
    dragOrigin.top + event.clientY - dragOrigin.pointerY,
  )
  if (next) dockPosition = next
}

function finishDrag(event: PointerEvent): void {
  if (!dragOrigin || dragOrigin.pointerId !== event.pointerId) return
  dragOrigin = null
  const handle = event.currentTarget
  if (handle instanceof HTMLElement && handle.hasPointerCapture(event.pointerId)) {
    handle.releasePointerCapture(event.pointerId)
  }
}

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
  const rect = dockElement?.getBoundingClientRect()
  if (!rect) return
  const left = dockPosition?.left ?? rect.left
  const top = dockPosition?.top ?? rect.top
  const step = event.shiftKey ? 48 : 16
  const next = clampPosition(left + horizontal * step, top + vertical * step)
  if (next) dockPosition = next
}

$effect(() => {
  const element = dockElement
  if (!element) return
  const observer = new ResizeObserver(constrainDock)
  observer.observe(element)
  const frame = requestAnimationFrame(constrainDock)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
  }
})
</script>

<svelte:window onresize={constrainDock} />

{#if !player.active && (count > 0 || pending)}
  <div
    bind:this={dockElement}
    data-selection-dock
    class="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-20 flex w-[calc(100%-1rem)] max-w-2xl flex-col gap-1.5 rounded-2xl border border-hairline/60 bg-surface-raised/95 px-2.5 py-2 shadow-lg backdrop-blur-md sm:px-3"
    style:left={dockPosition ? `${dockPosition.left}px` : "50%"}
    style:top={dockPosition ? `${dockPosition.top}px` : undefined}
    style:bottom={dockPosition ? "auto" : undefined}
    style:transform={dockPosition ? "none" : "translateX(-50%)"}
    role="status"
  >
    <div class="flex min-w-0 items-center gap-1.5">
      <button
        type="button"
        class="flex h-9 w-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-ink-muted/70 transition hover:bg-accent-soft hover:text-ink active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        aria-label="Move selection dock"
        aria-description="Drag to move; use arrow keys to nudge and Shift plus an arrow for larger moves."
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
      {#if pending}
        <span class="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
          Start
        </span>
      {/if}
      <span
        class="min-w-0 flex-1 truncate text-sm text-ink"
        title={pending ? pendingLabel : selectionLabel}
      >
        {pending ? pendingLabel : selectionLabel}
      </span>
      {#if !pending}
        <button
          type="button"
          class="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-accent px-3 text-sm font-semibold text-white transition hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={playSelected}
          aria-label={selection.wholeVerses ? "Play selected verses" : "Play selected words"}
          title="Play selection"
        >
          <svg class="mr-1.5" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5z"></path>
          </svg>
          Play
        </button>
        <button
          type="button"
          class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={() => (moreOpen = !moreOpen)}
          aria-label="More selection actions"
          aria-expanded={moreOpen}
          aria-controls="selection-more-actions"
          title="More selection actions"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8"></circle>
            <circle cx="12" cy="12" r="1.8"></circle>
            <circle cx="19" cy="12" r="1.8"></circle>
          </svg>
        </button>
      {:else}
        <button
          type="button"
          class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-ink active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={clearSelection}
          aria-label="Clear selection"
          title="Clear selection"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="m7 7 10 10M17 7 7 17"></path>
          </svg>
        </button>
      {/if}
    </div>
    {#if moreOpen && !pending}
      <div
        id="selection-more-actions"
        class="flex flex-wrap items-center justify-end gap-1 border-t border-hairline pt-1"
        role="group"
        aria-label="More selection actions"
      >
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={copySelected}
          aria-label="Copy selection"
          title="Copy selection"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="8" y="8" width="12" height="12" rx="2"></rect>
            <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"></path>
          </svg>
          Copy
        </button>
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={bookmarkSelected}
          aria-label="Bookmark selection"
          title="Bookmark selection"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-3.5L6 21V4.75z"></path>
          </svg>
          Bookmark
        </button>
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={onPractise}
          aria-label="Practise from this selection"
          title="Revise the learned ranges from here, words veiled"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 13a8 8 0 0 1 13.6-5.7L20 9.5"></path>
            <path d="M20 4.5v5h-5"></path>
            <path d="M20 11a8 8 0 0 1-13.6 5.7L4 14.5"></path>
            <path d="M4 19.5v-5h5"></path>
          </svg>
          Practise
        </button>
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          class:text-accent={learned}
          onclick={toggleLearned}
          aria-label={learned ? "Remove from memorisation" : "Mark selection as learned"}
          aria-pressed={learned}
          title={learned ? "Remove from memorisation" : "Mark as learned"}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5"></circle>
            <path d="m8.3 12.2 2.5 2.5 4.9-5.1"></path>
          </svg>
          Learned
        </button>
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={() => selection.toggleFocus()}
          aria-pressed={selection.focus}
          aria-label="Blur everything except the selection"
          title="Blur the rest of the page and read the selection in the page's ink"
        >
          Blur rest
        </button>
        <button
          type="button"
          class="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={clearSelection}
          aria-label="Clear selection"
          title="Clear selection"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="m7 7 10 10M17 7 7 17"></path>
          </svg>
          Clear
        </button>
      </div>
    {/if}
  </div>
{/if}

{#if !player.active && copied !== null}
  <div
    class="fixed bottom-22 left-2 right-2 z-20 mx-auto w-fit max-w-[calc(100vw-1rem)] rounded-full border border-hairline bg-surface px-4 py-2 text-center text-xs text-ink shadow-md sm:right-auto sm:left-1/2 sm:-translate-x-1/2"
  >
    {copied}
  </div>
{/if}
