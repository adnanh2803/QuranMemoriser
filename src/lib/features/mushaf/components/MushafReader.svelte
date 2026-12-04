<!--
  The mushaf reader: one page on screen, with horizontal slide turns.

  Page text chunks are loaded up front so navigation never waits for data.
  Only the visible page is mounted; its QCF font and neighboring fonts are
  warmed ahead of a turn. Reader rules live in ../model; this shell wires them
  to the components.
-->
<script lang="ts">
import "../mushaf.css"
import { untrack } from "svelte"
import { fly } from "svelte/transition"
import type { VerseKey } from "../../../domain/schemas"
import AudioBar from "../../audio/components/AudioBar.svelte"
import OfflineAudioDialog from "../../audio/components/OfflineAudioDialog.svelte"
import type { OfflineAudioRepository } from "../../audio/data/offline-audio-repository"
import { AudioPlayer } from "../../audio/model/player.svelte"
import type { BookmarkRepository } from "../data/bookmark-repository"
import type { MemorisationRepository } from "../data/memorisation-repository"
import type { CommandContext, MushafRepository } from "../data/mushaf-repository"
import type { PageFontRegistry } from "../data/page-fonts"
import { centreBelowForPage, DEFAULT_LINE_RATIO, fitStateFor } from "../model/page-fit"
import { ReaderBookmarks } from "../model/reader-bookmarks.svelte"
import { createReaderControls } from "../model/reader-controls.svelte"
import { ReaderData } from "../model/reader-data.svelte"
import { ReaderFollow } from "../model/reader-follow.svelte"
import { surahOfPage } from "../model/reader-helpers"
import { ReaderMemorisation } from "../model/reader-memorisation.svelte"
import { keyTurn, ReaderNavigation, swipeTurn } from "../model/reader-navigation.svelte"
import { PAGE_COUNT } from "../model/reader-page"
import { ReaderPlayback } from "../model/reader-playback.svelte"
import { cycleTheme } from "../model/reader-theme"
import { ReaderTypography } from "../model/reader-typography.svelte"
import {
  dispatchSelection,
  ExtendRun,
  type RunCandidate,
  type SelectionEngine,
  TapRun,
} from "../model/selection.svelte"
import AyahList from "./AyahList.svelte"
import MemorisationDialog from "./MemorisationDialog.svelte"
import MushafSheet from "./MushafSheet.svelte"
import ReaderMenu from "./ReaderMenu.svelte"
import ReaderNavDialog from "./ReaderNavDialog.svelte"
import SelectionBanner from "./SelectionBanner.svelte"

interface Props {
  repository: MushafRepository
  bookmarks: BookmarkRepository
  memorisationRepository: MemorisationRepository
  fonts: PageFontRegistry
  selection: SelectionEngine
  offlineAudio: OfflineAudioRepository
  context: Promise<CommandContext>
}

let {
  repository,
  bookmarks,
  memorisationRepository,
  fonts,
  selection,
  offlineAudio,
  context,
}: Props = $props()

let viewport = $state<HTMLElement | null>(null)
let stage = $state<HTMLElement | null>(null)
let stageWidth = $state(0)
let stageHeight = $state(0)
let listView = $state(false)
let menuOpen = $state(false)
let navOpen = $state(false)
let offlineAudioOpen = $state(false)
let memorisationOpen = $state(false)
let loadError = $state<string | null>(null)
let swipeOrigin: { x: number; y: number } | null = null
let suppressTapUntil = 0
const typography = new ReaderTypography()

const dialogOpen = $derived(menuOpen || navOpen || offlineAudioOpen || memorisationOpen)
// svelte-ignore state_referenced_locally - the dialog flag is a reactive getter
const controls = createReaderControls(() => dialogOpen)

function setError(message: string): void {
  loadError = message
}

function closeMenus(): void {
  listView = false
  menuOpen = false
}

// svelte-ignore state_referenced_locally - injected dependencies are stable for this component
const data = new ReaderData(repository, setError)
const navigation = new ReaderNavigation({
  surahs: () => data.surahs,
  meta: () => data.meta,
  onNavigate: closeMenus,
})
const player = new AudioPlayer(
  () => new Audio(),
  (url) => offlineAudio.localPlaybackUrl(url),
)
const playback = new ReaderPlayback(player)
// svelte-ignore state_referenced_locally - the preference is read once; the engine owns it after
const follow = new ReaderFollow(() => (listView = false))
const playingKey = $derived(
  follow.enabled && player.active ? (player.current?.key ?? null) : null,
)

// svelte-ignore state_referenced_locally - repository instance is stable for component lifetime
const readerBookmarks = new ReaderBookmarks(bookmarks)
// svelte-ignore state_referenced_locally - repository instance is stable for component lifetime
const memorisation = new ReaderMemorisation(memorisationRepository)

const current = $derived(navigation.current)
const turnDirection = $derived(navigation.turnDirection)
const meta = $derived(data.meta)
const surahs = $derived(data.surahs)
const ayahs = $derived(data.ayahs)
const ledger = $derived(data.ledger)
/** Learned coverage, or null until the word index has loaded. */
const coverage = $derived(memorisation.report(data.surahs, data.ledger))
const juz = $derived(meta ? repository.juzOfPage(current, meta) : null)
const hizb = $derived(meta ? repository.hizbOfPage(current, meta) : null)
const currentSurah = $derived(surahOfPage(surahs, current))
const fitBody = $derived(meta?.fit.body ?? 19.76)
const centreBelow = $derived(centreBelowForPage(current, meta?.fit.centreBelow ?? 0.55))
/** Null until the stage has been measured; the sheet then uses its CSS fallback. */
const fitInput = $derived(
  stageWidth > 0 && stageHeight > 0 ? { width: stageWidth, height: stageHeight, fitBody } : null,
)
const fitState = $derived(
  fitInput !== null
    ? fitStateFor(
        {
          ...fitInput,
          lineRatioPreference: typography.value.lineRatio,
          wordGapEm: typography.value.wordGapEm,
        },
        data.chunks.get(current)?.lines ?? [],
      )
    : null,
)
const lineRatio = $derived(fitState?.lineRatio ?? DEFAULT_LINE_RATIO)
const pageSize = $derived(fitState?.fontSize ?? null)
const decalScale = $derived(fitState?.decalScale ?? 1)

// Observe the stage, not the sheet: the sheet's height depends on the size we
// set, while the stage is bounded by the viewport.
$effect(() => {
  const el = stage
  if (!el) return
  const observer = new ResizeObserver(([entry]) => {
    if (!entry) return
    stageWidth = entry.contentRect.width
    stageHeight = entry.contentRect.height
  })
  observer.observe(el)
  return () => observer.disconnect()
})

// Dialogs keep the controls up; closing one starts the idle countdown again.
$effect(() => {
  controls.syncBlocked(dialogOpen)
  return controls.stop
})

$effect(() => {
  const bookmarkError = readerBookmarks.load()
  if (bookmarkError) setError(bookmarkError)
  const memorisationError = memorisation.load()
  if (memorisationError) setError(memorisationError)
  return data.load(PAGE_COUNT)
})

// Warm the visible page's font and its neighbors to keep slide turns immediate.
$effect(() => {
  const page = current
  for (
    let neighbor = Math.max(1, page - 1);
    neighbor <= Math.min(PAGE_COUNT, page + 1);
    neighbor++
  ) {
    fonts.warm(neighbor)
  }
})

$effect(() => {
  playback.syncSelection(
    player.active && player.source?.kind === "selection",
    selection.revision,
    selection.run !== null,
  )
})

$effect(() => {
  if (!follow.enabled || !player.active) return
  const track = player.current
  if (!track) return
  const ayah = ayahs.find((item) => `${item.surah}:${item.ayah}` === track.key)
  if (!ayah) return
  listView = false
  untrack(() => navigation.showPage(ayah.page))
})

function showPage(page: number): void {
  navigation.showPage(page)
}

function goToSurah(surah: number): void {
  navigation.goToSurah(surah)
}

function goToJuz(juzNumber: number): void {
  navigation.goToJuz(juzNumber)
}

function turn(by: number): void {
  navigation.turn(by)
}

/* ---- controls ------------------------------------------------------------ */

function onPagePointerDown(event: PointerEvent): void {
  if (listView || (event.pointerType === "mouse" && event.button !== 0)) return
  controls.touch()
  swipeOrigin = { x: event.clientX, y: event.clientY }
}

function onPagePointerUp(event: PointerEvent): void {
  const origin = swipeOrigin
  swipeOrigin = null
  if (!origin) return
  const by = swipeTurn(origin, event, listView)
  if (by === null) return
  suppressTapUntil = Date.now() + 350
  turn(by)
}

function onKeydown(event: KeyboardEvent): void {
  if (offlineAudioOpen || memorisationOpen) return
  const target = event.target as HTMLElement | null
  if (
    target &&
    (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")
  ) {
    return
  }
  controls.reveal()
  // The mushaf turns like the print: forward is to the left. Long jumps are
  // instant — animating across hundreds of sheets is a slow blur.
  const action = keyTurn(event)
  if (action === null) return
  event.preventDefault()
  if (action === "first") showPage(1)
  else if (action === "last") showPage(PAGE_COUNT)
  else turn(action)
}

/** Every selection gesture lands here: replace, or extend when asked. */
function select(candidate: RunCandidate, extend: boolean): void {
  if (Date.now() < suppressTapUntil) return
  dispatchSelection(selection, extend ? new ExtendRun(candidate) : new TapRun(candidate), context)
}

function tapAyah(key: VerseKey, extend: boolean): void {
  if (listView) {
    const ayah = ayahs.find((item) => `${item.surah}:${item.ayah}` === key)
    if (ayah) navigation.setCurrent(ayah.page)
  }
  select({ kind: "verse", key }, extend)
}

/** Bring one of the reader's dialogs up, dismissing the menu first. */
function openDialog(target: "nav" | "audio" | "memorisation"): void {
  controls.reveal()
  menuOpen = false
  navOpen = target === "nav"
  offlineAudioOpen = target === "audio"
  memorisationOpen = target === "memorisation"
}

function changeTheme(): void {
  cycleTheme()
}
</script>

<svelte:window
  onkeydown={onKeydown}
  onpointerup={onPagePointerUp}
  onpointercancel={() => (swipeOrigin = null)}
/>

<div
  class="relative flex h-[100svh] flex-col overflow-hidden bg-page text-ink"
>
  <div
    data-reader-toolbar
    role="group"
    aria-label="Reader controls"
    class="grid h-[calc(3.5rem_+_env(safe-area-inset-top))] shrink-0 grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-x-1 px-2 pt-[env(safe-area-inset-top)]"
    onpointerdown={() => controls.reveal()}
    onpointermove={() => controls.reveal()}
  >
    {#if !dialogOpen && controls.visible}
      <button
        type="button"
        class="col-start-1 flex h-10 w-10 items-center justify-center justify-self-start rounded-full border border-hairline bg-surface/95 text-ink-muted shadow-sm backdrop-blur-md transition hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={changeTheme}
        aria-label="Change theme"
        title="Change theme"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="4.2"></circle>
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"></path>
        </svg>
      </button>
    {/if}

    {#if !dialogOpen && controls.visible && currentSurah}
      <button
        type="button"
        class="col-start-2 flex h-10 w-fit min-w-0 max-w-full items-center justify-self-center gap-2 overflow-hidden rounded-full border border-hairline bg-surface/95 px-3 text-sm font-medium text-ink shadow-sm backdrop-blur-md transition hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={() => openDialog("nav")}
        aria-label="Current surah: {currentSurah.name}{juz ? `, Juz ${juz}` : ""}{hizb ? `, Hizb ${hizb}` : ""}. Open navigation"
        aria-haspopup="dialog"
        aria-expanded={navOpen}
        title="Go to surah, page, juz, or hizb"
      >
        {#if juz}
          <span class="shrink-0 text-xs text-ink-muted tabular-nums">Juz {juz}</span>
        {/if}
        <span class="min-w-0 truncate text-center text-sm font-semibold">
          <span class="tabular-nums text-ink-muted">{currentSurah.surah}.</span>
          {currentSurah.name}
        </span>
        {#if hizb}
          <span class="shrink-0 text-xs text-ink-muted tabular-nums">Hizb {hizb}</span>
        {/if}
        <svg
          class="h-4 w-4 shrink-0 text-ink-muted"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6"></path>
        </svg>
      </button>
    {:else if !dialogOpen && !controls.visible && currentSurah}
      <button
        type="button"
        class="col-start-2 flex h-11 w-11 items-center justify-center justify-self-center rounded-full text-ink-muted/50 transition hover:bg-accent-soft hover:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={() => controls.reveal()}
        onpointerdown={(event) => event.stopPropagation()}
        onpointermove={(event) => event.stopPropagation()}
        aria-label="Show reader controls"
        title="Show reader controls"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="5" cy="12" r="1.7"></circle>
          <circle cx="12" cy="12" r="1.7"></circle>
          <circle cx="19" cy="12" r="1.7"></circle>
        </svg>
      </button>
    {/if}

    <ReaderMenu
      open={menuOpen}
      visible={controls.visible && !dialogOpen}
      onClose={() => (menuOpen = false)}
      onOpen={() => {
        controls.reveal()
        menuOpen = true
      }}
      onOpenOfflineAudio={() => openDialog("audio")}
      onOpenMemorisation={() => openDialog("memorisation")}
      memorisationVisible={memorisation.show}
      onToggleMemorisation={(visible) => memorisation.setShow(visible)}
    />
  </div>

  <main
    bind:this={viewport}
    onpointerdown={onPagePointerDown}
    class="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-none bg-page"
  >
    {#if loadError}
      <p class="mx-auto mt-6 max-w-xl rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800" role="alert">{loadError}</p>
    {/if}
    {#if listView}
      <AyahList scrollElement={viewport} {ayahs} {selection} bookmarks={readerBookmarks.saved} onTap={tapAyah} />
    {:else}
      <div class="page-stage sheet-anchor" bind:this={stage}>
        {#key current}
          <div
            class="page-slide"
            in:fly={{ x: turnDirection * 96, duration: 240 }}
            out:fly={{ x: -turnDirection * 96, duration: 240 }}
          >
            <MushafSheet
              page={current}
              chunk={data.chunks.get(current) ?? null}
              {fitBody}
              {centreBelow}
              {lineRatio}
              fontSize={pageSize}
              {decalScale}
              typography={typography.value}
              {fonts}
              {selection}
              {playingKey}
              {ledger}
              bookmarkedKeys={readerBookmarks.saved}
              bookmarkedWordRanges={readerBookmarks.wordRanges}
              memorisationRanges={memorisation.visibleMarks}
              onSelect={select}
            />
          </div>
        {/key}
      </div>
    {/if}
  </main>

  <SelectionBanner
    {selection}
    {repository}
    {bookmarks}
    {memorisation}
    {player}
    {context}
    onPlay={() => playback.noteStarted()}
    onBookmarks={(keys) => (readerBookmarks.saved = keys)}
    onWordBookmarks={(ranges) => (readerBookmarks.wordRanges = ranges)}
  />
  <AudioBar
    {player}
    {surahs}
    {selection}
    followRecitation={follow.enabled}
    onFollowRecitationChange={(enabled) => follow.set(enabled)}
  />
  <ReaderNavDialog
    open={navOpen}
    {surahs}
    {ayahs}
    {meta}
    {current}
    {coverage}
    onClose={() => (navOpen = false)}
    onGoSurah={goToSurah}
    onGoJuz={goToJuz}
    onGoPage={showPage}
  />
  <OfflineAudioDialog
    open={offlineAudioOpen}
    {surahs}
    initialSurah={currentSurah?.surah ?? null}
    currentReciterId={player.reciterId}
    repository={offlineAudio}
    onClose={() => (offlineAudioOpen = false)}
  />
  <MemorisationDialog
    open={memorisationOpen}
    {surahs}
    {coverage}
    onClose={() => (memorisationOpen = false)}
    onGoSurah={goToSurah}
  />
</div>
