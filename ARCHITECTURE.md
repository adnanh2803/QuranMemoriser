# Architecture

QuranMemoriser is an offline-first PWA: a Madani Mushaf rendered from 604
page-specific QCF fonts, shipped data files, and cached recitations. The app
must work with no network after installation, so asset paths, caching, and
validation are part of the design rather than deployment details.

## Dependency rule

```text
components  ->  model  ->  domain
     |             |
     +------>  data  ->  domain
```

- `domain/` owns shared types and schemas. It is framework-agnostic and imports
  nothing from features.
- `data/` owns I/O: `fetch`, Cache API, `localStorage`, clipboard, fonts. It may
  depend on `domain`, never on `model` or components.
- `model/` owns state, commands, and pure use cases. It may depend on `domain`
  and on data **interfaces** (types only), never on concrete browser APIs.
- `components/` render and forward user intents. They may use model engines and
  receive data adapters as props from the composition root.

`src/App.svelte` is the composition root: it constructs repositories, engines,
and registries once and injects them. Do not construct them inside leaf
components, and do not reach for `localStorage`, `document`, or `fetch` there.

`npm run lint:clean` enforces these directions along with file-size limits and
documented type escape hatches; it runs as part of `npm run lint`.

## Directory guide

| Path                                     | Put here                                               |
| ---------------------------------------- | ------------------------------------------------------ |
| `src/lib/domain/`                        | Zod schemas, shared primitives (`verseKey`, word refs) |
| `src/lib/features/<feature>/components/` | Small, focused Svelte UI                               |
| `src/lib/features/<feature>/model/`      | Reactive engines, commands, pure helpers               |
| `src/lib/features/<feature>/data/`       | Repositories, storage/cache adapters, data shaping     |
| `src/lib/pwa/`                           | Service worker, registration, update status            |
| `scripts/`                               | Deterministic data fetch/build pipeline                |
| `tests/unit/`                            | Model and repository logic (Vitest)                    |
| `tests/e2e/`                             | User-visible flows (Playwright)                        |

A feature owns its UI, state, and data access. Cross-feature imports go through
`domain/` or a small typed interface, not through another feature's component.

## Established patterns

- **Repositories** validate every response with the shared schemas before it
  reaches the app (`mushaf-repository.ts`, `bookmark-repository.ts`,
  `offline-audio-repository.ts`). Promise caches dedupe fetches and invalidate
  on failure.
- **Commands** express user intents. `selection.svelte.ts` defines
  `SelectionCommand` implementations executed with a `CommandContext`; prefer
  this for new interactive behaviours over imperative component handlers.
- **Engines** hold reactive state (`SelectionEngine`, `AudioPlayer`,
  `ReaderBookmarks`, `ReaderMemorisation`, `ReaderPlan`, `ReaderPractice`,
  `ReaderStruggles`, `UpdateNotice`). Keep them testable via injected ports.
- **Memorisation** stores learned word ranges (`MemorisationRepository`) and
  measures them over the printed words in `model/memorisation-coverage.ts`;
  `ReaderMemorisation` owns the marks and the coverage read model. No scheduling
  or review state is persisted.
- **Struggle words** store the printed spots a reader stumbles on
  (`StruggleRepository`), the run marked from the selection dock and the day it
  was marked; `ReaderStruggles` owns them, the sheet rules them in the
  memorisation layer and the Hifz panel starts a sitting over them. They stay on
  the device and are not exchanged by sync.
- **Sync** is a separate feature (`features/sync/`): the local stores stay the
  source of truth, and `SyncEngine` exchanges what changed since its last
  snapshot, one row per saved thing, so two devices never overwrite each other's
  ranges. The Supabase REST client, its tokens and the project settings sit in
  `data/` behind injected ports; nothing else in the app talks to the network.
- **Pure helpers** do layout and formatting (`settle.ts`, `sheet-overlays.ts`,
  `playlists.ts`, `reader-helpers.ts`). Prefer adding a helper over growing a
  component.
- **Asset paths** are base-aware (`import.meta.env.BASE_URL`) for subpath
  deploys. Generated `public/data/` and `public/fonts/` are gitignored.

## Adding a feature

1. Identify the responsibility: render, decide, or fetch/persist.
2. Put the decision logic in `model/` with explicit input/output types; inject
   browser boundaries as small ports.
3. Keep the component under ~300 lines; extract presentational children and
   effect/lifecycle helpers when it grows.
4. Add unit tests for the new model/repository seam and an E2E test for any
   user-visible flow.
5. Run the checks below before finishing.

## Verification

```sh
npm run check          # svelte-check
npm run lint           # Biome + structural clean-code rules
npm test               # Vitest unit tests
npm run test:e2e       # builds first, then Playwright against dist/
npm run build          # prebuild fetches/builds data, then Vite
```

`playwright test` alone is guarded: it fails if `dist/` is older than the
source. The preview server serves the built bundle, so E2E must test a fresh
build. Generated data is cached locally; `npm run data:fetch` and
`npm run data:build` are only needed when changing the pipeline or its inputs.

`prototypes/` holds untracked design experiments and is excluded from lint and
app builds. Do not import from it into `src/`.

See `TESTING.md` for the test strategy and `DESIGN_SYSTEM.md` for styling and
component conventions.
