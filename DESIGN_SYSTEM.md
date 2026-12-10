# Design System

QuranMemoriser preserves the Madani Mushaf visual language: centred opening folios, justified body lines and calligraphic surah names. These rules keep the UI consistent across mobile, tablet, and desktop.

## CSS tokens

All feature-scoped CSS should reuse tokens from `src/app.css` before adding new ones:

| Token              | Meaning                            |
| ------------------ | ---------------------------------- |
| `--page`           | Parchment background color         |
| `--ink`            | Primary text color                 |
| `--mushaf-ink`     | Mushaf glyph color (82% of ink)    |
| `--accent`         | Action color                       |
| `--accent-soft`    | Accent tint for hover states       |
| `--bg`             | Surface background for cards/menus |
| `--color-hairline` | Subtle divider color               |
| `--font-sans`      | UI typeface                        |
| `--font-serif`     | Quranic text typeface              |

Define new tokens in `src/app.css` under the appropriate theme block (light/dark/sepia), not inline in feature CSS.

### Mushaf sheet tokens

The sheet's geometry is runtime data, so `MushafSheet.svelte` writes these
variables as an inline style on `.sheet`. Reader-facing typography comes from
`model/typography.ts` (persisted as `qm.typography`); the rest is measured from
the stage.

| Variable           | Meaning                                                         |
| ------------------ | --------------------------------------------------------------- |
| `--m-size`         | Measured type size in px (absent until the stage is measured)   |
| `--m-line-ratio`   | Line box as a multiple of the type size (the print's 1.6, or 1.5-1.9 from the reader) |
| `--m-line-justify` | `space-between` (justify) or `center`                           |
| `--m-word-gap`     | Extra gap between printed words, in em                          |
| `--m-fit-body`     | The page's printed em budget from `meta.json`                   |
| `--m-line-h`       | Derived line height: `calc(var(--m-line-ratio) * 1em)`          |
| `--m-decal-scale`  | Keeps a stacked opening's decal at the standard physical size   |

Keep these variables as the only coupling between `model/page-fit.ts`,
`model/settle.ts` and the feature CSS. The opening folios (1-2) and the last
folios (600-604) centre their lines through `.m-line.m-short`, so the words keep
the print's own gaps; every folio between them stays justified. A reader's centre
preference applies the same alignment to those pages.

## Component standards

### File size

- **Target:** < 300 lines per source file
- **Soft limit:** 300–400 lines — consider splitting
- **Hard limit:** 500 lines (app source)

When a component approaches 300 lines, extract presentational children into `components/` and move pure logic to `model/`.

### Naming

- Components: `PascalCase.svelte` (e.g. `NavItem.svelte`, `ReaderMenu.svelte`)
- CSS classes: `kebab-case` with feature prefix when shared (e.g. `.nav-item`, `.mushaf-area`, `.sheet-foot`)
- BEM-style within a component: `.block__element--modifier` (e.g. `.nav-item__title`, `.nav-item.active`)

### Props

- Use Svelte 5 `$props()` with explicit TypeScript interfaces
- Every prop needs a JSDoc comment describing its purpose
- Avoid boolean prop creep; prefer union types or separate components

### RTL / Arabic

- The mushaf area uses `direction: rtl`
- Arabic preview text uses `dir="rtl"` and the calligraphic font stack (Amiri, Noto Naskh Arabic, Scheherazade New)
- Arabic glyphs have tall ascenders and descenders — never clip vertically with `overflow: hidden` + small `line-height`; use `max-height` with `line-height: 1.6+` or let text wrap
- Surah numbers and Arabic names in navigation rows stay plain text: no badge, pill, background, or border. The active row is marked by its background and accented names.
- Surah headers on the Mushaf page use the traced ornamental frame; the surah name stays live text, never baked into the SVG.

### Colors

- Mushaf glyphs: `--mushaf-ink` (softer than UI ink)
- Revelation marks: `color-mix(in srgb, var(--mushaf-ink) 50%, var(--page))` — quiet, blended toward paper
- Muted text: `var(--color-ink-muted)` or `color-mix(in srgb, var(--color-ink) 60%, transparent)`
- Hover states: `var(--color-accent-soft)` — subtle, never bold

### Spacing

- Row padding: `10px 8px` mobile, `13px 12px` desktop
- Row gap: `12px` between leading index and body
- Divider: `inset 0 -1px` hairline between rows, not full borders
- Border radius: `10px`–`12px` for interactive rows

## Prohibited patterns

- No `overflow: hidden` + `white-space: nowrap` + small `line-height` on Arabic text (clips ascenders)
- No background/border on the number or Arabic name in nav rows, including the active row
- No hard-coded inline styles; use CSS classes and tokens. Inline styles are acceptable only for runtime values (e.g. computed sheet size, virtual-list transforms)
- No `!important` in feature CSS
- No importing from `prototypes/` into `src/`
