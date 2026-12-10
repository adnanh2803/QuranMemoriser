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
import PlanDialog from "../../memorisation/components/PlanDialog.svelte"
import PracticeBar from "../../memorisation/components/PracticeBar.svelte"
import type { MemorisationRepository } from "../../memorisation/data/memorisation-repository"
import type { PlanRepository } from "../../memorisation/data/plan-repository"
import type { StruggleRepository } from "../../memorisation/data/struggle-repository"
import { createReaderWiring } from "../../memorisation/model/reader-wiring.svelte"
import type { SyncEngine } from "../../sync/model/sync.svelte"
import type { BookmarkRepository } from "../data/bookmark-repository"
import type { CommandContext, MushafRepository } from "../data/mushaf-repository"
import type { PageFontRegistry } from "../data/page-fonts"
import { ReaderBookmarks } from "../model/reader-bookmarks.svelte"
import { createReaderControls } from "../model/reader-controls.svelte"
import { ReaderData } from "../model/reader-data.svelte"
import { createReaderFit } from "../model/reader-fit.svelte"
import { ReaderFollow } from "../model/reader-follow.svelte"
import { createReaderGestures } from "../model/reader-gestures.svelte"
import { surahOfPage } from "../model/reader-helpers"
import { ReaderNavigation } from "../model/reader-navigation.svelte"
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
import MushafSheet from "./MushafSheet.svelte"
import ReaderNavDialog from "./ReaderNavDialog.svelte"
import ReaderToolbar from "./ReaderToolbar.svelte"
import SelectionBanner from "./SelectionBanner.svelte"

interface Props {
  repository: MushafRepository
  bookmarks: BookmarkRepository
  memorisationRepository: MemorisationRepository
  planRepository: PlanRepository
  struggleRepository: StruggleRepository
  sync: SyncEngine
  fonts: PageFontRegistry
  selection: SelectionEngine
  offlineAudio: OfflineAudioRepository
  context: Promise<CommandContext>
}

let {
  repository,
  bookmarks,
  memorisationRepository,
  planRepository,
  struggleRepository,
  sync,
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
let planOpen = $state(false)
let loadError = $state<string | null>(null)
const typography = new ReaderTypography()

const dialogOpen = $derived(menuOpen || navOpen || offlineAudioOpen || planOpen)
// svelte-ignore state_referenced_locally - the dialog flag is a reactive getter
const controls = createReaderControls(() => dialogOpen)

function setError(message: string): void {
  loadError = message
}

function closeMenus(): void {
  listView = false
  menuOpen = false
  selection.clear()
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
const playingKey = $derived(follow.enabled && player.active ? (player.current?.key ?? null) : null)

// svelte-ignore state_referenced_locally - repository instance is stable for component lifetime
const readerBookmarks = new ReaderBookmarks(bookmarks)
// svelte-ignore state_referenced_locally - the feature's stores are created once, and the wiring owns them
const wiring = createReaderWiring({
  memorisation: memorisationRepository,
  plan: planRepository,
  struggles: struggleRepository,
  selection,
  player,
  sync,
  context,
  surahs: () => data.surahs,
  ayahs: () => data.ayahs,
  ledger: () => data.ledger,
  showPage,
  hideList: () => (listView = false),
  closePlan: () => (planOpen = false),
  onError: setError,
})
const { memorisation, plan, practice, struggles, voice, planActions } = wiring

const current = $derived(navigation.current)
const turnDirection = $derived(navigation.turnDirection)
const meta = $derived(data.meta)
const surahs = $derived(data.surahs)
const ayahs = $derived(data.ayahs)
const ledger = $derived(data.ledger)
const juz = $derived(meta ? repository.juzOfPage(current, meta) : null)
const hizb = $derived(meta ? repository.hizbOfPage(current, meta) : null)
const currentSurah = $derived(surahOfPage(surahs, current))
/** The sheet's size, line grid and centring, measured from the stage. */
const fit = createReaderFit({
  width: () => stageWidth,
  height: () => stageHeight,
  meta: () => data.meta,
  chunk: () => data.chunks.get(navigation.current) ?? null,
  page: () => navigation.current,
  typography: () => typography.value,
})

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
  wiring.load()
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

// A page turn brings the reader's chrome back: the surah pill names the folio it
// turned to, so no ellipsis has to be found to bring it up. It idles out again
// after the usual delay, and a pointer over the band or a key reveals it.
$effect(() => {
  void current
  controls.reveal()
})

/**
 * A pointer over the floating toolbar brings the controls back. The band only
 * takes pointer events on its buttons, so the page behind it stays readable and
 * selectable; the move itself arrives here.
 */
function revealFromTop(event: PointerEvent): void {
  if (controls.visible) return
  if (event.clientY > controls.revealZone) return
  controls.reveal()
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

/** Swipes, arrow keys and the post-swipe tap guard, resolved in the model. */
const gestures = createReaderGestures({
  isList: () => listView,
  isBlocked: () => dialogOpen,
  reveal: () => controls.reveal(),
  touch: () => controls.touch(),
  turn: (by) => turn(by),
  showPage: (page) => showPage(page),
  pageCount: PAGE_COUNT,
})

sync.attach({ bookmarks: readerBookmarks, memorisation, plan })

/** Every selection gesture lands here: replace, or extend when asked. */
function select(candidate: RunCandidate, extend: boolean): void {
  if (practice.active) return
  if (gestures.suppressed) return
  dispatchSelection(selection, extend ? new ExtendRun(candidate) : new TapRun(candidate), context)
}

function tapAyah(key: VerseKey, extend: boolean): void {
  if (practice.active) return
  if (listView) {
    const ayah = ayahs.find((item) => `${item.surah}:${item.ayah}` === key)
    if (ayah) navigation.setCurrent(ayah.page)
  }
  select({ kind: "verse", key }, extend)
}

/** Bring one of the reader's dialogs up, dismissing the menu first. */
function openDialog(target: "nav" | "audio" | "plan"): void {
  controls.reveal()
  menuOpen = false
  navOpen = target === "nav"
  offlineAudioOpen = target === "audio"
  planOpen = target === "plan"
  // A plan without a surah has nothing to propose; start where the reader is.
  if (target === "plan" && plan.settings.surah === null && currentSurah !== null) {
    const error = plan.setSurah(currentSurah.surah)
    if (error) setError(error)
  }
}

function changeTheme(): void {
  cycleTheme()
}
</script>

<!-- A swipe anywhere on screen turns the page: the window hears the drag, so
     the toolbar band, the printed page and the player bar all swipe. A control
     keeps its own drag, and an open dialog blocks the turn. -->
<svelte:window
  onkeydown={(event) => gestures.keydown(event, offlineAudioOpen || planOpen)}
  onpointerdown={gestures.pointerDown}
  onpointerup={gestures.pointerUp}
  onpointercancel={gestures.cancel}
/>

<div class="relative flex h-[100svh] flex-col overflow-hidden bg-page text-ink">
  <ReaderToolbar
    visible={controls.visible}
    blocked={dialogOpen}
    surah={currentSurah}
    {sync}
    {juz}
    {hizb}
    {menuOpen}
    onReveal={() => controls.reveal()}
    onTheme={changeTheme}
    onOpenNav={() => openDialog("nav")}
    onOpenMenu={() => {
      controls.reveal()
      menuOpen = true
    }}
    onCloseMenu={() => (menuOpen = false)}
    onOpenOfflineAudio={() => openDialog("audio")}
    onOpenPlan={() => openDialog("plan")}
    planSummary={wiring.planSummary}
    memorisationVisible={memorisation.show}
    onToggleMemorisation={(visible) => memorisation.setShow(visible)}
  />

  <PracticeBar
    {practice}
    recorder={voice.recorder}
    label={wiring.practiceLabel}
    onListen={wiring.listen}
    onRecord={() => voice.toggle()}
    onRecite={(enabled) => voice.setRecite(enabled)}
  />

  <main
    bind:this={viewport}
    onpointermove={revealFromTop}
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
              fitBody={fit.fitBody}
              centreBelow={fit.centreBelow}
              lineRatio={fit.lineRatio}
              fontSize={fit.fontSize}
              typography={typography.value}
              {fonts}
              {selection}
              {playingKey}
              {ledger}
              bookmarkedKeys={readerBookmarks.saved}
              bookmarkedWordRanges={readerBookmarks.wordRanges}
              focusRun={selection.focus ? selection.run : wiring.veiledRun === null ? practice.current : null}
              memorisationRanges={memorisation.visibleMarks}
              struggleRanges={struggles.runs}
              veiledRun={wiring.veiledRun}
              onSelect={select}
            />
          </div>
        {/key}
      </div>
    {/if}
  </main>

  {#if !practice.active}
    <SelectionBanner
      {selection}
      {repository}
      {bookmarks}
      {memorisation}
      {struggles}
      {player}
      {context}
      onPlay={() => playback.noteStarted()}
      onBookmarks={(keys) => (readerBookmarks.saved = keys)}
      onWordBookmarks={(ranges) => (readerBookmarks.wordRanges = ranges)}
      onLearned={planActions.noteLearned}
      onPractise={planActions.practiseSelection}
    />
  {/if}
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
    coverage={wiring.coverage}
    onClose={() => (navOpen = false)}
    onGoSurah={goToSurah}
    onGoJuz={goToJuz}
    onGoPage={showPage}
    onOpenHifz={() => openDialog("plan")}
  />
  <OfflineAudioDialog
    open={offlineAudioOpen}
    {surahs}
    initialSurah={currentSurah?.surah ?? null}
    currentReciterId={player.reciterId}
    repository={offlineAudio}
    onClose={() => (offlineAudioOpen = false)}
  />
  <PlanDialog
    open={planOpen}
    plan={wiring.dailyPlan}
    settings={plan.settings}
    streak={plan.streak}
    recentDays={plan.recentDays}
    today={plan.today}
    {surahs}
    struggles={struggles.words}
    onClose={() => (planOpen = false)}
    onStartReview={planActions.startReview}
    onOpenPortion={planActions.openPortion}
    onLearnPortion={planActions.learnPortion}
    onChooseSurah={planActions.chooseSurah}
    onSetDailyAyat={planActions.setDailyAyat}
    onSetRepeats={planActions.setRepeats}
    onSetSabqiPages={planActions.setSabqiPages}
    onSetManzilPages={planActions.setManzilPages}
    onCheckStruggles={wiring.checkStruggles}
    onShowStruggle={wiring.showStruggle}
    onForgetStruggle={wiring.forgetStruggle}
  />
</div>
