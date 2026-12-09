<!--
  The selection banner: a movable overlay for the current selection and its actions.
  It only exists while ayahs are selected. Where it floats and how it is dragged
  belong to ../model/selection-dock; this shell draws it and runs its actions.
-->
<script lang="ts">
import { parseVerseKey, type VerseKey } from "../../../domain/schemas"
import type { AudioPlayer } from "../../audio/model/player.svelte"
import {
  buildSelectionPlaylist,
  selectionPlaybackLabel,
} from "../../audio/model/selection-playback"
import type { ReaderMemorisation } from "../../memorisation/model/reader-memorisation.svelte"
import type { ReaderStruggles } from "../../memorisation/model/reader-struggles.svelte"
import type { BookmarkRepository, WordRangeBookmark } from "../data/bookmark-repository"
import type { CommandContext, MushafRepository } from "../data/mushaf-repository"
import type { SelectionEngine, SelectionRun } from "../model/selection.svelte"
import { SelectionDock } from "../model/selection-dock.svelte"
import SelectionActionIcon from "./SelectionActionIcon.svelte"

interface Props {
  selection: SelectionEngine
  repository: MushafRepository
  bookmarks: BookmarkRepository
  player: AudioPlayer
  /** The learned runs the selection can be marked into, or removed from. */
  memorisation: ReaderMemorisation
  /** The spots the reader stumbles on, marked or dropped from the selection. */
  struggles: ReaderStruggles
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
  struggles,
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
/** Where the dock sits on the page, dragged by its grip or nudged by the keys. */
const dock = new SelectionDock({
  rect: () => dockElement?.getBoundingClientRect() ?? null,
  page: () => ({ width: window.innerWidth, height: window.innerHeight }),
})

const count = $derived(selection.size)
const pending = $derived(selection.pending)
/** The current run, or null while a start is only marked. */
const run = $derived(selection.run)
const learned = $derived(run !== null && memorisation.has(run))
/** The selection is already kept as a spot the reader stumbles on. */
const struggled = $derived(run !== null && struggles.has(run))
/** The marked start's hint: where the range begins, and what comes next. */
const pendingLabel = $derived(
  pending ? `${pending.surah}:${pending.ayah} · word ${pending.word} — tap the end` : "",
)
const selectionLabel = $derived(selectionPlaybackLabel(selection))
/** A labelled action in the More row: an icon above its word, quiet until hovered. */
const moreAction =
  "inline-flex min-h-10 min-w-14 flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] font-medium transition hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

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

/** Keep the selection as a spot to check, or drop the one it is already in. */
function toggleStruggle(): void {
  const current = selection.run
  if (current === null) return
  const amount = `${selection.size} ${selection.size === 1 ? "word" : "words"}`
  if (struggles.has(current)) {
    const error = struggles.remove(current)
    flash(error ?? `Dropped ${amount} you struggle with`)
    return
  }
  const error = struggles.add(current)
  flash(error ?? `Marked ${amount} you struggle with`)
}

$effect(() => {
  const element = dockElement
  if (!element) return
  const observer = new ResizeObserver(() => dock.constrain())
  observer.observe(element)
  const frame = requestAnimationFrame(() => dock.constrain())
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
  }
})
</script>

<svelte:window onresize={() => dock.constrain()} />

{#if !player.active && (count > 0 || pending)}
  <div
    bind:this={dockElement}
    data-selection-dock
    class="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-20 flex w-[calc(100%-1rem)] max-w-2xl flex-col gap-1.5 rounded-2xl border border-hairline/60 bg-surface-raised/95 px-2.5 py-2 shadow-lg backdrop-blur-md sm:px-3"
    style:left={dock.position ? `${dock.position.left}px` : "50%"}
    style:top={dock.position ? `${dock.position.top}px` : undefined}
    style:bottom={dock.position ? "auto" : undefined}
    style:transform={dock.position ? "none" : "translateX(-50%)"}
    role="status"
  >
    <div class="flex min-w-0 items-center gap-1.5">
      <button
        type="button"
        class="flex h-9 w-8 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-ink-muted/70 transition hover:bg-accent-soft hover:text-ink active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        aria-label="Move selection dock: drag it, or use the arrow keys, with Shift for larger moves"
        title="Drag to move; use arrow keys to nudge"
        aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight"
        onpointerdown={dock.startDrag}
        onpointermove={dock.moveDrag}
        onpointerup={dock.finishDrag}
        onpointercancel={dock.finishDrag}
        onlostpointercapture={dock.finishDrag}
        onkeydown={dock.nudge}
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
      <span class="sr-only">{pending ? pendingLabel : selectionLabel}</span>
      {#if !pending}
        <button
          type="button"
          class="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-accent px-3 text-sm font-semibold text-white transition hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={playSelected}
          aria-label={selection.wholeVerses ? "Play selected verses" : "Play selected words"}
          title="Play selection"
        >
          <SelectionActionIcon action="play" class="mr-1.5 h-4 w-4" />
          Play
        </button>
        <button
          type="button"
          class="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border border-hairline px-3 text-sm font-semibold text-info transition hover:bg-accent-soft active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          onclick={onPractise}
          aria-label="Hifz this selection"
          title="Hifz: look, recite, record and compare the selection"
        >
          <SelectionActionIcon action="practise" class="h-4 w-4" />
          Hifz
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
      {/if}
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
          class="{moreAction} text-ink-muted"
          onclick={copySelected}
          aria-label="Copy selection"
          title="Copy selection"
        >
          <SelectionActionIcon action="copy" />
          Copy
        </button>
        <button
          type="button"
          class="{moreAction} text-bookmark"
          onclick={bookmarkSelected}
          aria-label="Bookmark selection"
          title="Bookmark selection"
        >
          <SelectionActionIcon action="bookmark" />
          Bookmark
        </button>
        <button
          type="button"
          class="{moreAction} {learned ? 'bg-accent-soft text-accent' : 'text-accent'}"
          onclick={toggleLearned}
          aria-label={learned ? "Remove from memorisation" : "Mark selection as learned"}
          aria-pressed={learned}
          title={learned ? "Remove from memorisation" : "Mark as learned"}
        >
          <SelectionActionIcon action="learned" />
          Learned
        </button>
        <button
          type="button"
          class="{moreAction} {struggled ? 'bg-accent-soft text-info' : 'text-info'}"
          onclick={toggleStruggle}
          aria-label={struggled
            ? "Drop from the words you struggle with"
            : "Mark as a word you struggle with"}
          aria-pressed={struggled}
          title={struggled ? "Drop from your struggles" : "Mark as a word you struggle with"}
        >
          <SelectionActionIcon action="struggle" />
          Struggle
        </button>
        <button
          type="button"
          class="{moreAction} {selection.focus ? 'bg-bookmark-soft text-bookmark' : 'text-ink-muted'}"
          onclick={() => selection.toggleFocus()}
          aria-pressed={selection.focus}
          aria-label="Blur everything except the selection"
          title="Blur the rest of the page and read the selection in the page's ink"
        >
          <SelectionActionIcon action="blur" />
          Blur rest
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
