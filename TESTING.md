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
- Opening-folio centring
- Device fit (mobile, tablet, desktop)
- Audio download and offline playback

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
npm run check         # svelte-check (type safety)
npm run lint          # Biome (formatting + lint)
```

Run all four before finishing substantial changes.

## Coverage expectations

There is no percentage gate, but every public function in `model/` and `data/` should have at least one test. When fixing a bug, add a regression test that fails before the fix and passes after.
