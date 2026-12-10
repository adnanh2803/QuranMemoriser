# Testing Standards

QuranMemoriser uses two layers of testing:

- **Unit tests** (Vitest) — pure logic in `model/` and `data/`. Fast, deterministic, no DOM.
- **E2E tests** (Playwright) — user-visible flows against a fresh `dist/`. Slow but high-confidence.

## Where tests live

| Type | Directory              | Framework  | Target                       |
| ---- | ---------------------- | ---------- | ---------------------------- |
| Unit | `tests/unit/*.test.ts` | Vitest     | `model/` and `data/` modules |
| E2E  | `tests/e2e/*.spec.ts`  | Playwright | User flows against `dist/`   |

## Naming conventions

- Unit test files: `tests/unit/<module-name>.test.ts` (matches source file name)
- E2E test files: `tests/e2e/<flow-name>.spec.ts` (describes a user flow)
- Test descriptions: plain English, present tense, no "should" — e.g. `"centres every ayah line on the opening folios"`

## What to test

### Unit tests (model/data)

For every new module in `model/` or `data/`, add unit tests covering:

- **Pure functions** — every branch, edge case, and invalid input
- **Classes with state** — initial state, state transitions, derived values
- **Repository adapters** — mock the storage boundary (`localStorage`, `fetch`, `Cache API`); test parse, validate, save, remove
- **Error paths** — invalid JSON, missing keys, network failure, storage quota

Do not test DOM rendering in unit tests. Mount components only in E2E.

### E2E tests (user flows)

For every user-visible behavior, add an E2E test. Current flows include:

- Page turn (swipe, keyboard, navigation dialog)
- Surah/juz/hizb selection and revelation-mark placement
- Verse selection and the selection dock
- Theme toggle
- Opening-folio centring, and the last folios' own word gaps
- Device fit (mobile, tablet, desktop)
- Audio download and offline playback
- Memorisation marks, sheet rules, surah percentages, the progress panel and the
  marks visibility toggle
- The daily plan: proposed portion, due reviews, the veiled review sitting,
  grading, streak and day log
- Revising a surah from the progress panel, and from the selection dock
- Struggle words: marking a spot from the selection dock, its rule on the page,
  the Hifz list of spots with their days, and the sitting that checks them
- Recording your own recitation during a review, with a fake microphone port
  (the real one needs a permission prompt, so unit tests never ask for it)
- Text size: the fitted page is unchanged at 100%, and above it the page is
  dragged rather than swiped (add the enlarged-page case with the control)
- Account and sync: no E2E unless a test project is configured, since signing in
  goes through an email or Google; `tests/unit/sync-progress.test.ts` covers the
  exchange itself with plain objects, and a `fetch` stand-in would cover the REST
  client without a project

Use `test.use({ serviceWorkers: "block" })` to prove Cache API fallback. Test
only controls that exist in the app: when a UI control is removed, remove its
E2E test rather than restoring unused UI.

## Test isolation

- Each E2E test navigates to `/` fresh; do not rely on state from a previous test.
- Unit tests must not share mutable state; create fresh instances per `it()`.
- Mock `localStorage` in unit tests; do not write to real storage.

## Running tests

```sh
npm test              # Vitest unit tests (run once)
npm run test:e2e      # builds dist/, then Playwright
npm run test:e2e:fast # Playwright only; global-setup refuses a stale dist/
npm run check         # svelte-check (type safety)
npm run lint          # Biome (formatting + lint)
```

`npm test`, `npm run check` and `npm run lint` need no generated Quran data, so
they stay fast. `npm run test:e2e` runs `vite build`, whose `prebuild` reuses
`public/data/` and `public/fonts/` when the pipeline and its sources are
unchanged; the first build on a machine pays for fetching and generating them.
`npm run test:e2e:fast` skips the build entirely, which is the loop to use while
editing only tests: its global setup fails with a clear message if `dist/` is older
than the app source.

Run all four before finishing substantial changes.

## Coverage expectations

There is no percentage gate, but every public function in `model/` and `data/` should have at least one test. When fixing a bug, add a regression test that fails before the fix and passes after.
