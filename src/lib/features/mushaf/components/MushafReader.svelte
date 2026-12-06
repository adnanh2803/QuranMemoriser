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
import type {
  MemorisationMark,
  MemorisationRepository,
} from "../../memorisation/data/memorisation-repository"
import type { CommandContext, MushafRepository } from "../data/mushaf-repository"
import type { PageFontRegistry } from "../data/page-fonts"
import type { PlanRepository } from "../../memorisation/data/plan-repository"
import type { SyncEngine } from "../../sync/model/sync.svelte"
import {
  buildDailyPlan,
  EMPTY_PLAN,
  firstPageOf,
} from "../../memorisation/model/plan-portion"
import { createPlanActions } from "../../memorisation/model/plan-actions"
import { createPracticeHooks, listenTo } from "../../memorisation/model/practice-audio"
import { PracticeVoice } from "../../memorisation/model/practice-voice"
import { ReaderBookmarks } from "../model/reader-bookmarks.svelte"
import { createReaderControls } from "../model/reader-controls.svelte"
import { ReaderData } from "../model/reader-data.svelte"
import { createReaderFit } from "../model/reader-fit.svelte"
import { ReaderFollow } from "../model/reader-follow.svelte"
import { createReaderGestures } from "../model/reader-gestures.svelte"
import { planSummaryText, runVersesLabel, surahOfPage } from "../model/reader-helpers"
import { ReaderMemorisation } from "../../memorisation/model/reader-memorisation.svelte"
import { ReaderNavigation } from "../model/reader-navigation.svelte"
import { PAGE_COUNT } from "../model/reader-page"
import { ReaderPlan } from "../../memorisation/model/reader-plan.svelte"
import { ReaderPlayback } from "../model/reader-playback.svelte"
import { ReaderPractice } from "../../memorisation/model/reader-practice.svelte"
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
import MemorisationDialog from "../../memorisation/components/MemorisationDialog.svelte"
import MushafSheet from "./MushafSheet.svelte"
import PlanDialog from "../../memorisation/components/PlanDialog.svelte"
import PracticeBar from "../../memorisation/components/PracticeBar.svelte"
import ReaderNavDialog from "./ReaderNavDialog.svelte"
import ReaderToolbar from "./ReaderToolbar.svelte"
import SelectionBanner from "./SelectionBanner.svelte"

interface Props {
  repository: MushafRepository
  bookmarks: BookmarkRepository
  memorisationRepository: MemorisationRepository
  planRepository: PlanRepository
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
let memorisationOpen = $state(false)
let planOpen = $state(false)
let loadError = $state<string | null>(null)
const typography = new ReaderTypography()

const dialogOpen = $derived(
  menuOpen || navOpen || offlineAudioOpen || memorisationOpen || planOpen,
)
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
const playingKey = $derived(
  follow.enabled && player.active ? (player.current?.key ?? null) : null,
)

// svelte-ignore state_referenced_locally - repository instance is stable for component lifetime
const readerBookmarks = new ReaderBookmarks(bookmarks)
// svelte-ignore state_referenced_locally - repository instance is stable for component lifetime
const memorisation = new ReaderMemorisation(memorisationRepository)
// svelte-ignore state_referenced_locally - repository instance is stable for component lifetime
const plan = new ReaderPlan(planRepository)
const practice = new ReaderPractice({
  onFocus: focusMark,
  onLearn: (run) => planActions.learnRun(run),
  ...createPracticeHooks({
    memorisation,
    plan,
    player,
    clearTake: () => voice.clearTake(),
    onError: setError,
  }),
})
const voice = new PracticeVoice(() => practice, () => player, sync.takes)

const current = $derived(navigation.current)
const turnDirection = $derived(navigation.turnDirection)
const meta = $derived(data.meta)
const surahs = $derived(data.surahs)
const ayahs = $derived(data.ayahs)
const ledger = $derived(data.ledger)
/** Learned coverage, or null until the word index has loaded. */
const coverage = $derived(memorisation.report(data.surahs, data.ayahs, data.ledger))
/** The day's plan, or the empty plan until the word index has loaded. */
const dailyPlan = $derived.by(() => {
  const words = memorisation.wordsPerVerse(data.surahs, data.ledger)
  if (words === null || data.surahs.length === 0) return EMPTY_PLAN
  return buildDailyPlan({
    surahs: data.surahs,
    wordsPerVerse: words,
    marks: memorisation.marks,
    settings: plan.settings,
    log: plan.log,
    today: plan.today,
  })
})
const practiceLabel = $derived(practice.current ? runVersesLabel(surahs, practice.current) : "")
/** The run the sheet hides while it is recorded; null in every other step. */
const veiledRun = $derived(practice.stage === "record" ? practice.current : null)
const planSummary = $derived(planSummaryText(dailyPlan, plan.streak, surahs))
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
  const memorisationError = memorisation.load()
  if (memorisationError) setError(memorisationError)
  const planError = plan.load()
  if (planError) setError(planError)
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

/** Swipes, arrow keys and the post-swipe tap guard, resolved in the model. */
const gestures = createReaderGestures({
  isList: () => listView,
  reveal: () => controls.reveal(),
  touch: () => controls.touch(),
  turn: (by) => turn(by),
  showPage: (page) => showPage(page),
  pageCount: PAGE_COUNT,
})

/** Bring a reviewed range on screen and clear the sheet of a selection. */
function focusMark(mark: MemorisationMark): void {
  const page = firstPageOf(ayahs, mark)
  if (page !== null) navigation.showPage(page)
  // A sitting is read on the printed page, so the ayah list steps aside.
  listView = false
  selection.clear()
  if (practice.recite) void listenToCurrent()
}

/** Play the current range through the reciter; the reader recites along. */
function listenToCurrent(): void {
  const mark = practice.current
  if (mark === null) return
  voice.silence()
  void listenTo(player, context, surahs, mark, setError)
}

/** The plan's own commands: starting a sitting, showing and learning the portion. */
const planActions = createPlanActions({
  plan,
  memorisation,
  practice,
  dailyPlan: () => dailyPlan,
  surahs: () => data.surahs,
  ayahs: () => data.ayahs,
  selection,
  context,
  showPage,
  closePlan: () => (planOpen = false),
  onError: setError,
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
function openDialog(target: "nav" | "audio" | "memorisation" | "plan"): void {
  controls.reveal()
  menuOpen = false
  navOpen = target === "nav"
  offlineAudioOpen = target === "audio"
  memorisationOpen = target === "memorisation"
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

<svelte:window
  onkeydown={(event) =>
    gestures.keydown(event, offlineAudioOpen || memorisationOpen || planOpen)}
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
    onOpenMemorisation={() => openDialog("memorisation")}
    onOpenPlan={() => openDialog("plan")}
    {planSummary}
    memorisationVisible={memorisation.show}
    onToggleMemorisation={(visible) => memorisation.setShow(visible)}
  />

  <PracticeBar
    {practice}
    recorder={voice.recorder}
    label={practiceLabel}
    onListen={listenToCurrent}
    onRecord={() => voice.toggle()}
    onRecite={(enabled) => voice.setRecite(enabled)}
  />

  <main
    bind:this={viewport}
    onpointerdown={gestures.pointerDown}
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
              decalScale={fit.decalScale}
              typography={typography.value}
              {fonts}
              {selection}
              {playingKey}
              {ledger}
              bookmarkedKeys={readerBookmarks.saved}
              bookmarkedWordRanges={readerBookmarks.wordRanges}
              focusRun={selection.focus ? selection.run : practice.stage === "record" ? null : practice.current}
              memorisationRanges={memorisation.visibleMarks}
              veiledRun={veiledRun}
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
    onPractise={planActions.practiseSurah}
  />
  <PlanDialog
    open={planOpen}
    plan={dailyPlan}
    settings={plan.settings}
    streak={plan.streak}
    recentDays={plan.recentDays}
    today={plan.today}
    {surahs}
    onClose={() => (planOpen = false)}
    onStartReview={planActions.startReview}
    onOpenPortion={planActions.openPortion}
    onLearnPortion={planActions.learnPortion}
    onChooseSurah={planActions.chooseSurah}
    onSetDailyAyat={planActions.setDailyAyat}
    onSetRepeats={planActions.setRepeats}
  />
</div>
