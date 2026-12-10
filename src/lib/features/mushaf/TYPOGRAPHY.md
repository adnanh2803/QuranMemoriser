# Sheet typography: adjustable spacing and alignment

Status: implemented (page mode)
Scope: `src/lib/features/mushaf/`

## Context

A mushaf page is drawn as a picture of the print. `public/data/pages/pNNN.json`
gives a fixed 15-line grid (8 lines on the two front-matter pages); each word is
one QCF v1 private-use codepoint rendered in that page's own font, so a word is
an independent box and the browser does no Arabic shaping.

The layout is driven by three things:

- `model/page-fit.ts` picks one type size for every glyph from the stage width
  and the 15-line height budget (`fit.body`, the printed measure, and
  `lineRatio` 1.6). The stage is the whole window: the toolbar, title pill and
  docks float over the page, and only the folio stays reserved below the grid.
  A stage taller than the printed page keeps the print's rows and shows the sheet
  centred, with the page's own white above and below.
- `model/settle.ts` measures each line's natural width and shrinks a line that
  overflows. The opening folios (1-2) and the last folios (600-604) centre their
  lines, so their words keep the print's own gaps; elsewhere CSS
  `justify-content: space-between` spreads the rest, and a closing line below
  the print's own threshold centres.
- `styles/layout.css` owns the line box (`--m-line-h`) and the word boxes.

A reader's spacing and alignment preference (`qm.typography`) is layered on top
of that pipeline without changing the glyphs.

## Goal

Let the reader adjust **row spacing**, **word spacing** and **line alignment**
deterministically while keeping:

- the 15-line page inside the stage (folio visible, no clipping);
- the page-fit and settle behaviour that already works;
- the E2E invariant "word layout width == canvas-measured advance";
- selected-word ink and bookmark geometry stay correct after a settings change.

## Non-goals

- No canvas/WebGL renderer. The DOM gives word selection, theme styling and
  tests for free, and 15 lines x ~10 words is trivial for the browser.
- No per-row spacing. The 15-line grid is the print's identity; per-row gaps
  would break line-start alignment (see the page 554 line-4 fix).
- No letter-level spacing. QCF v1 glyphs are whole words; letter spacing only
  exists in the continuous `UthmanicHafs` list view.
- No flow/reflow mode. A reader who wants rows to breathe without shrinking the
  type needs a second renderer; page mode is deliberately fixed.

## Design

### Model

`model/typography.ts`, following the `model/reader-theme.ts` pattern:

```ts
export interface SheetTypography {
  /** null = the print's 1.6 line grid. */
  lineRatio: number | null
  /** Extra space between words, in em. 0 = the print's own spacing. */
  wordGapEm: number
  /** Page mode: justify the measure, or centre every line. */
  align: "justify" | "center"
  /** The fitted print size, scaled; above 1 the page is dragged to be read. */
  sizeScale: number
}

export const DEFAULT_TYPOGRAPHY: Readonly<SheetTypography>
export function parseTypography(raw: string | null): SheetTypography // clamp + fall back
export function normalizeTypography(value: SheetTypography): SheetTypography
export function clampLineRatio(value: number): number
export function clampWordGap(value: number): number
export function clampSizeScale(value: number): number
export function loadTypography(): SheetTypography
export function saveTypography(value: SheetTypography): void
export function typographyStyle(value: SheetTypography): string
```

Persistence: one `qm.typography` JSON key, validated and clamped on load, the
same way `qm.theme` is handled. Values are clamped at the boundary, so a
hand-edited localStorage entry cannot break layout. `typographyStyle()` writes
the CSS variables the sheet reads, plus a `zoom` once the text is enlarged.
The size is stepped from the reader menu; above the fitted size the slide is
laid out in flow and the stage pans, so printed line widths never break.

Ranges:

| Setting      | Range            | Step   | Default          |
| ------------ | ---------------- | ------ | ---------------- |
| line spacing | 1.5 - 1.9        | 0.05   | 1.6 (the print)  |
| word spacing | 0 - 0.5em        | 0.05em | 0                |
| alignment    | justify / centre | -      | justify          |

### CSS contract

Variables only; no behavioural CSS change:

```css
.m-line {
  justify-content: var(--m-line-justify, space-between);
  column-gap: var(--m-word-gap, 0em);
}
```

- `justify`: `space-between` plus `column-gap: wordGapPx`. CSS still
  distributes the remaining slack, so the current justification is preserved
  and the gap is a minimum on top of it.
- `center`: `justify-content: center` plus the same gap. This is the printed
  setting for the opening folios and for the last folios, whose short surahs keep
  their own word gaps; the preference applies it everywhere else.
- The 0.3em basmalah breathing margin (`openings.css`, `page-fit.ts`) stays
  em-based and keeps working.

### Layout math

Per line, in `model/settle.ts`:

```text
measure   = box.clientWidth - line padding            (existing)
advance_i = word box width / line font-size           (cached in em)
gapPx     = wordGapEm * line font-size
natural   = sum(advance_i) * font-size + gapPx * (n - 1)
```

- `natural > measure` -> existing `shrinkPercent()` inline `font-size`, with
  height and line-height locked in px to the current ratio. With the printed
  measure as the em base this only fires on rounding, so every line keeps one
  glyph size.
- otherwise -> no shrink; `column-gap` + `justify-content` do the rest.

Two supporting changes ship with it:

1. **Natural width is cached in em.** The old `data-nat` stored `width / avail`,
   which went stale when the stage or the type size changed and could not
   represent a gap. Each line now caches `data-nat-em` and `data-nat-gap`, so
   `resettle()` can reuse it safely and a changed gap invalidates only the gap.
2. **A settings change re-settles the painted sheet.** `MushafSheet` watches
   the typography model and calls `session.relayout()`, which re-derives the
   line geometry without hiding the sheet. Selected-word ink follows the theme
   token, while bookmark bands are repainted from live rects.

### Fit budget

`model/page-fit.ts`:

- `lineRatio = userRatio ?? DEFAULT_LINE_RATIO` (1.6). The print's row pitch is
  kept on every stage: a short stage shrinks the type instead of tightening the
  rows, and a tall stage keeps them instead of stretching them.
- The printed measure is the em base, so one glyph size serves every line. It
  takes the line's own 0.3em gutter and the reader's word gaps, or dense lines
  overflow and shrink unevenly:

  ```text
  base = fitBody + 0.3 + wordGapEm * (WIDEST_WORDS_PER_LINE - 1)
  ```

  `WIDEST_WORDS_PER_LINE` is 12, the densest printed line (page 554); a line
  of twelve words has eleven gaps.
- Width budget: `(width - 2px) / base`. The 2px matches the sheet's
  `--sheet-pad-x` and `--sheet-pad-right` (`SHEET_GUTTER_PX`), so the widest
  line lands exactly on the measure and is not shrunk back.
- Height budget: `(height - 24) / (15 * lineRatio + extraEm)`. The 24px is the
  sheet's own folio line (`SHEET_OVERHEAD_PX`); the reader's toolbar and docks
  float over the page, so nothing is reserved for them. `extraEm` carries the
  basmalah's breathing margin.
- The type size is `min(width budget, height budget)`. A stage taller than the
  printed page (about `fitBody : 15 × lineRatio`, or 1 : 1.22) is width-bound,
  so the 15-row page keeps the print's proportions and sits centred, with the
  page's white above and below; a shorter stage is height-bound, so the type
  shrinks and the page is narrower than the stage, centred sideways.

Trade-off: the row gap is the line box, so a larger ratio shrinks the type. At
393 x 659: ratio 1.5 gives ~25.2px, ratio 1.8 gives ~22.3px. That is the honest
limit of a fixed 15-line page.

### Preferences

The settings panel no longer carries typography controls, so the stored
`qm.typography` value is what remains of the reader's own spacing. `MushafReader`
owns the model (`model/reader-typography.svelte.ts`, which still writes through
with `saveTypography()`) and passes the value to the sheet.

- **Line spacing**: Auto, then 1.50 to 1.90 in 0.05 steps.
- **Word spacing**: 0.0 to 0.5em in 0.05em steps.
- **Alignment**: Justify / Centre. The opening folios (1-2) and the last folios
  (600-604) always centre, whatever it says.

## Implementation phases

All phases are landed.

| #   | Change                                    | Files                                                                   | Tests                                                  |
| --- | ----------------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------ |
| 1   | Typography model, persistence, clamping   | `model/typography.ts` (new)                                             | `tests/unit/typography.test.ts`                        |
| 2   | Fit budget and reader wiring              | `model/page-fit.ts`, `components/MushafReader.svelte`                   | `tests/unit/page-fit.test.ts`                          |
| 3   | Settle/layout: em cache, gap, alignment   | `model/settle.ts`, `styles/layout.css`, `components/MushafSheet.svelte` | `tests/unit/settle.test.ts`                            |
| 4   | Controls UI (since removed from the menu) | `components/ReaderMenu.svelte`                                          | -                                                      |
| 5   | End-to-end guards                         | `tests/e2e/device-fit.spec.ts`                                          | widened grid, word gap, centre alignment, stored ratio |
| 6   | Docs                                      | `DESIGN_SYSTEM.md` (tokens), this file (status)                         | -                                                      |

## Test plan

Unit (`tests/unit/typography.test.ts`, `settle.test.ts`, `page-fit.test.ts`):

- clamp and persistence round-trip; reset returns the defaults;
- a hand-edited key cannot leave the range;
- `fitStateFor` keeps the print's ratio, or the reader's, and still fits 15 lines;
- `fitStateFor` fits one glyph size to the width on a tall stage and caps it by
  height only on a short one;
- `centreBelowForPage` centres the opening and the last folios, and keeps the
  print's own threshold between them, for a surah's closing line;
- natural width in em adds the gap between each pair and is invariant across
  font sizes;
- the gap is included in the overflow test;
- a one-word line adds no gap.

E2E (`tests/e2e/device-fit.spec.ts`):

- widened grid (1.9 ratio, 0.5em gap): 15 lines, folio visible, sheet bottom
  inside the stage, no word past the sides;
- word gap: every space between adjacent word boxes is at least
  `wordGapEm x line font-size`;
- one glyph size: a word on page 4 and one on page 604 have the same size;
- fixed rows: on a tall phone the line boxes stay `1.6 x type` and the 15 rows
  are centred with equal white above and below;
- last folios: every line on page 604 is centred and no space between its words
  exceeds the reader's gap;
- stored setting: a 1.8 ratio / 0.4em gap applies the variables and keeps
  every line box at that ratio.

Manual:

- iPhone 15, 375 x 560, 320 x 480, Chromium and WebKit;
- pages 1-2 (centred openings), 554 (basmalah + mid-page surah), 584/585
  (name band on the previous page's last line), 604 (three openings, short
  surahs centred).

## Risks and mitigations

| Risk                                                | Mitigation                                                                                    |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A larger row gap shrinks type below comfort         | Clamp 1.5-1.9, with the print's 1.6 as the default                                             |
| Word gap overflows dense pages unevenly             | Include the gap in the width budget with the densest line's gap count                         |
| Opening folios and page-top surah names regress     | Keep `centreBelow` and the name band on the previous page's last line; E2E covers pages 1-2 and 584/585 |
| A tall stage leaves white above and below the page  | The page is centred and keeps the print's rows; E2E measures the white above and below          |
| Selected-word color is lost after a settings change | Selection color follows the selected class and theme token; the stored-setting test covers it |
| Stale `data-nat` after a type-size change           | Replaced by the em cache (`data-nat-em` / `data-nat-gap`)                                     |

## Rollout

Defaults are the current print behaviour, so a reader with no stored preference
sees no change. `npm run check`, `npm run lint`, `npm test -- --run` and
`npm run test:e2e` cover the change.

## Decisions taken

1. **Scope** - page mode only. Flow mode is a second renderer and is deferred.
2. **Controls** - line spacing + word spacing + justify/centre + reset. The
   controls were later dropped from the menu; only the stored value remains.
3. **Alignment** - justify and centre only, keeping the mushaf look.
4. **UI home** - a section inside `ReaderMenu`, next to Download recitations;
   removed with the controls.
