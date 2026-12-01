<script lang="ts" module>
/** Arabic-Indic numerals for the folio, as the print. */
const arabicNumber = new Intl.NumberFormat("ar-EG")
</script>

<!--
  One mushaf sheet: the paper, its running head, the printed lines and the
  folio. The shell reserves the sheet's height (its line count on the 15-line
  grid); the lines are drawn once the page's chunk and its own QCF font are
  in, and settled against the measure before they are shown.
-->
<script lang="ts">
import type { MushafWord, PageChunk, VerseKey } from "../../../domain/schemas"
import type { WordRangeBookmark } from "../data/bookmark-repository"
import type { WordIdentity } from "../data/mushaf-repository"
import type { PageFontRegistry } from "../data/page-fonts"
import type { WordLedger } from "../data/word-ledger"
import type { RunCandidate, SelectionEngine, WordRef } from "../model/selection.svelte"
import { SheetRenderSession } from "../model/sheet-render"
import { type SheetTypography, typographyStyle } from "../model/typography"
import {
  endsRun,
  isAyahEnd,
  isPendingRef,
  refInRanges,
  startsRun,
  strokeContinuedAfter,
  strokeContinuedBefore,
} from "../model/word-decorations"
import SurahDecal from "./SurahDecal.svelte"
import SurahTitle from "./SurahTitle.svelte"

interface Props {
  page: number
  chunk: PageChunk | null
  fitBody: number
  centreBelow: number
  /** Line-grid ratio chosen from the stage's width/height limits. */
  lineRatio: number
  /** Measured page size in px; null until the stage has been measured. */
  fontSize: number | null
  /** Keeps a stacked opening's decal at the standard page's physical size. */
  decalScale: number
  /** The reader's spacing and alignment choices. */
  typography: SheetTypography
  fonts: PageFontRegistry
  selection: SelectionEngine
  /** Slot indexes within verses, for word-granular selection. */
  ledger: WordLedger | null
  bookmarkedKeys: VerseKey[]
  bookmarkedWordRanges: WordRangeBookmark[]
  onSelect: (candidate: RunCandidate, extend: boolean) => void
}

let {
  page,
  chunk,
  fitBody,
  centreBelow,
  lineRatio,
  fontSize,
  decalScale,
  typography,
  fonts,
  selection,
  ledger,
  bookmarkedKeys,
  bookmarkedWordRanges,
  onSelect,
}: Props = $props()
const bookmarkedSet = $derived(new Set(bookmarkedKeys))
const hasOpening = $derived(chunk?.lines.some((line) => line.kind === "opening") ?? false)
const sheetStyle = $derived(
  `--m-fit-body:${fitBody};--m-line-ratio:${lineRatio};--m-decal-scale:${decalScale};${typographyStyle(typography)}${
    fontSize !== null ? ` --m-size:${fontSize}px;` : ""
  }`,
)

let box = $state<HTMLDivElement | null>(null)
let bookmarkLayer = $state<HTMLDivElement | null>(null)
let ready = $state(false)
/** Overlays may paint once the face is usable, or has definitely failed. */
let overlayReady = $state(false)
let session: SheetRenderSession | null = null
let longPressTimer: ReturnType<typeof setTimeout> | null = null
let longPressOrigin: { x: number; y: number } | null = null
let longPressFired = false

$effect(() => {
  if (!chunk) {
    session?.stop()
    session = null
    ready = false
    overlayReady = false
    return
  }
  session?.stop()
  ready = false
  overlayReady = false
  const controller = new SheetRenderSession({
    box: () => box,
    bookmarkLayer: () => bookmarkLayer,
    page,
    fonts,
    centreBelow,
    wordGapEm: () => typography.wordGapEm,
    onBusy: () => {
      ready = false
    },
    onFontSettled: () => {
      overlayReady = true
    },
    onReady: () => {
      ready = true
      overlayReady = true
    },
    continuedAfter: (el) => strokeContinuedAfter(refOf(el), selection.run),
  })
  session = controller
  controller.start()
  return () => {
    controller.stop()
    if (session === controller) session = null
  }
})

// The settle ratio (line width over measure) survives a resize; re-run to
// re-derive the shrunk percentages and the short-line threshold. Ignore the
// observer's first delivery, which only reports the initial observation.
$effect(() => {
  const el = box
  if (!el || !chunk) return
  let first = true
  const observer = new ResizeObserver(() => {
    if (first) {
      first = false
      return
    }
    session?.resettle()
  })
  observer.observe(el)
  return () => observer.disconnect()
})

$effect(() => {
  void selection.run
  void selection.size
  void selection.pending
  if (!overlayReady) return
  session?.refreshSelection()
})

$effect(() => {
  void bookmarkedKeys
  void bookmarkedWordRanges
  void bookmarkLayer
  if (!overlayReady) return
  session?.refreshBookmarks()
})

// A spacing or alignment change re-settles the lines without hiding the
// painted sheet. The first run only records the setting the page opened with.
let typographyKey = ""
$effect(() => {
  const key = `${typography.lineRatio}:${typography.wordGapEm}:${typography.align}`
  if (typographyKey === "") {
    typographyKey = key
    return
  }
  if (typographyKey === key) return
  typographyKey = key
  session?.relayout()
})

const wordIdentity = (word: MushafWord): WordIdentity => ({
  surah: word.s,
  ayah: word.a,
  page,
  glyph: word.g,
})

const tapWord = (word: MushafWord) => (event: MouseEvent) => {
  if (longPressFired) {
    longPressFired = false
    return
  }
  event.stopPropagation()
  // Tapping a word selects its verse from the first word through it; the
  // verse-end medallion is the last slot, so it selects the whole verse.
  // Shift-tap, Ctrl/Cmd+click or a long press extends the run instead.
  onSelect(
    { kind: "word", word: wordIdentity(word) },
    event.shiftKey || event.ctrlKey || event.metaKey,
  )
}

function beginLongPress(word: MushafWord, event: PointerEvent): void {
  if (event.pointerType === "mouse") return
  stopLongPress()
  longPressFired = false
  longPressOrigin = { x: event.clientX, y: event.clientY }
  longPressTimer = setTimeout(() => {
    longPressTimer = null
    longPressOrigin = null
    longPressFired = true
    // The touch equivalent of shift-tap: extend the run through the word.
    onSelect({ kind: "word", word: wordIdentity(word) }, true)
  }, 450)
}

function moveLongPress(event: PointerEvent): void {
  const origin = longPressOrigin
  if (!origin) return
  if (Math.abs(event.clientX - origin.x) > 12 || Math.abs(event.clientY - origin.y) > 12) {
    stopLongPress()
  }
}

function endLongPress(): void {
  stopLongPress()
  if (longPressFired) setTimeout(() => (longPressFired = false), 0)
}

function stopLongPress(): void {
  if (longPressTimer) clearTimeout(longPressTimer)
  longPressTimer = null
  longPressOrigin = null
}

const isEnd = (word: MushafWord): boolean => isAyahEnd(word.e)
const wordRef = (word: MushafWord): WordRef | null => {
  const index = ledger?.wordIndex(`${page}:${word.g}`)
  return index === undefined ? null : { surah: word.s, ayah: word.a, word: index }
}
const isSelected = (word: MushafWord): boolean => {
  const ref = wordRef(word)
  return ref !== null && selection.isWordSelected(ref)
}
const isBookmarked = (word: MushafWord): boolean =>
  bookmarkedSet.has(`${word.s}:${word.a}` as VerseKey)
const isWordBookmarked = (word: MushafWord): boolean =>
  refInRanges(wordRef(word), bookmarkedWordRanges)

/** The first saved word of each printed line: where a strip segment begins. */
const isBookmarkStart = (words: MushafWord[], index: number): boolean =>
  startsRun(words, index, (word) => isBookmarked(word) || isWordBookmarked(word))

/** The word a tap has marked as the selection's start, waiting for the end. */
const isPending = (word: MushafWord): boolean => isPendingRef(wordRef(word), selection.pending)
const isSelectedStart = (words: MushafWord[], index: number): boolean =>
  startsRun(words, index, isSelected)
const isSelectedEnd = (words: MushafWord[], index: number): boolean =>
  endsRun(words, index, isSelected)
const isPageFirstWord = (word: MushafWord): boolean => {
  const firstLine = chunk?.lines.find((line) => line.kind === "words")
  return firstLine?.kind === "words" && firstLine.words[0] === word
}
const isPageLastWord = (word: MushafWord): boolean => {
  const lastLine = [...(chunk?.lines ?? [])].reverse().find((line) => line.kind === "words")
  return lastLine?.kind === "words" && lastLine.words.at(-1) === word
}
/** The stroke reaches back past this page: the run began on an earlier
 * one, so the page's first bar lands square on the line's start edge. A
 * selection that merely begins at the page's first word stays a pill. */
const isStrokeContinuedBefore = (ref: WordRef | null): boolean =>
  strokeContinuedBefore(ref, selection.run)
/** The stroke runs on past this page: the run ends on a later one, so the
 * page's last bar reaches square to the line's end edge. */
const isStrokeContinuedAfter = (ref: WordRef | null): boolean =>
  strokeContinuedAfter(ref, selection.run)
/** A word's ref from its painted element, for the geometry passes. */
const refOf = (el: HTMLElement): WordRef | null => {
  const g = el.dataset.g
  if (g === undefined) return null
  return wordRef({ g, s: Number(el.dataset.s), a: Number(el.dataset.a) })
}
</script>

<section
  class="sheet"
  data-page={page}
  style={sheetStyle}
>
  <header class="sheet-head"></header>

  <div class="mushaf-area">
    <!-- The glyphs are private-use codepoints: gibberish to reading modes, so
         the text block is hidden and whole-ayah selection is ours to draw. -->
    <!-- svelte-ignore a11y_no_static_element_interactions a11y_click_events_have_key_events -->
    <div
      class="mushaf"
      class:ready
      class:opening-folio={page <= 2}
      class:has-opening={hasOpening}
      bind:this={box}
      style="font-family:'{fonts.familyFor(page)}';"
      aria-hidden="true"
    >
      <div class="m-bookmark-layer" bind:this={bookmarkLayer}></div>
      {#if chunk}
        {#each chunk.lines as line, lineIndex (line.line)}
          {#if line.kind === "surah"}
            <!-- Every surah the page opens gets its name; a mid-page opening is
                 marked only here, since the running head carries no surah. -->
            <div class="m-line m-surah">
              <SurahDecal><SurahTitle surah={line.surah} /></SurahDecal>
            </div>
          {:else if line.kind === "opening"}
            <!-- A surah whose basmalah fills the page's first line: the same
                 traced frame as a standard surah, with the name stacked above
                 the basmalah so no printed line is added to the 15-line grid. -->
            <div class="m-line m-opening">
              <SurahDecal><SurahTitle surah={line.surah} /></SurahDecal>
              <span class="m-basmalah-run">{line.glyphs.split("|").join(" ")}</span>
            </div>
          {:else if line.kind === "basmalah"}
            <div class="m-line m-basmalah">
              <span class="m-basmalah-run">{line.glyphs.split("|").join(" ")}</span>
            </div>
          {:else if line.kind === "blank"}
            <!-- A spacer where the print put the next surah's name band. -->
            <div class="m-line m-blank"></div>
          {:else}
            <!-- A printed line of words; only the words themselves are targets. -->
            <div class="m-line m-ayah">
              {#each line.words as word, index (index)}
                <!-- The sheet is a picture of a page: pointer-driven whole-ayah
                     selection is deliberate, and the text block is hidden. -->
                <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
                <span
                  class="m-word"
                  class:m-end={isEnd(word)}
                  class:m-selected={isSelected(word)}
                  class:m-bookmarked={isBookmarked(word)}
                  class:m-word-bookmarked={isWordBookmarked(word)}
                  class:m-bookmark-start={isBookmarkStart(line.words, index)}
                  class:m-pending={isPending(word)}
                  class:m-selected-start={isSelectedStart(line.words, index)}
                  class:m-selected-end={isSelectedEnd(line.words, index)}
                  class:m-selected-run-start={isSelectedStart(line.words, index)}
                  class:m-selected-page-edge-start={isSelected(word) && isPageFirstWord(word) && isStrokeContinuedBefore(wordRef(word))}
                  class:m-selected-page-edge-end={isSelected(word) && isPageLastWord(word)}
                  data-s={word.s}
                  data-a={word.a}
                  data-g={word.g}
                  onpointerdown={(event) => beginLongPress(word, event)}
                  onpointermove={moveLongPress}
                  onpointerup={endLongPress}
                  onpointercancel={endLongPress}
                  onclick={tapWord(word)}
                >
                  {#each word.g.split(" ") as part, partIndex (partIndex)}
                    {#if partIndex > 0}<i class="m-gap"></i>{/if}{part}
                  {/each}
                </span>
              {/each}
            </div>
          {/if}
        {/each}
      {/if}
    </div>
    {#if !ready}
      <div class="sheet-loading" aria-live="polite">
        <span class="sheet-loading__spinner" aria-hidden="true"></span>
        <span class="sheet-loading__label">{chunk ? "Preparing page…" : "Loading page…"}</span>
      </div>
    {/if}
  </div>

  <footer class="sheet-foot">
    <span class="folio">{arabicNumber.format(page)}</span>
  </footer>
</section>
