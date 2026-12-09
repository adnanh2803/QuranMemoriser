# QuranMemoriser

Offline-first Madani Mushaf reader with QCF v1 page-font rendering, verse
selection, search, surah/juz/page navigation, a virtualized ayah list, local
bookmarks, and a memorisation tracker that rules learned passages on the page
and reports coverage per surah; the rules can be hidden from the reader menu.
A daily plan proposes the next ayat of the surah you are memorising, and splits the
learned ranges due today into the recent ones (sabqi, learned in the last 30 days)
and the older ones (manzil), each within its own budget of printed pages, and runs a
review sitting on the page itself, one
step at a time: the range is read with the rest of the page blurred, recited
from memory as many times as the plan asks, then recorded while it is hidden, and
last compared beside your own recitation — blurred again — and graded "Needs work",
"Good" or "Solid". The grade sets when it comes back, from tomorrow out to a month,
never later than one whole revision cycle at the plan's page budgets; and how many
times a range is recited before recording is set with the plan's daily
target. The review bar floats over the page: drag it by its grip to a freer spot, or
fold it into a small pill, and it stays that way for the next sitting. Each range is
brought to the top of the sheet first, so the bar never sits over the words.
Recordings stay on this device and are only ever kept on your own account.
**Hifz**, in the reader menu and in the navigation sheet, is the one place the plan
opens: the surah being memorised, its next new ayat, the ranges due today in each
portion with what waits for tomorrow, and the sitting's settings. **Go to it** starts
a hifz sitting on that new portion, and the
**Hifz** button in the selection dock does the same for the selection. Both step through
look, recite the plan's number of times, record and compare, then save the range as learned. Entries are
local, with a streak and a day log. Learned words are reported as a percentage on
every surah, page, juz and hizb row of the navigation sheet. A selection can be
read on its own: **Blur rest** in the selection dock blurs every other word of the
page and shows the selection in the page's own ink, kept on the device between
selections. Words that keep slipping while reciting are marked from the same
dock — **Struggle** — and ruled dotted on the page: Hifz lists them with the day
they were marked, **Check** runs a sitting over them, and a row or its ✕ brings
one back on screen or drops it. They are kept on this device.

Progress can cross devices: connect your own Supabase project, sign in with a
magic link or Google, and bookmarks, learned ranges with their review dates, the
plan and your own recitations are exchanged with your other devices. Reading and
selection keep working offline; nothing is uploaded while signed out.
The Mushaf view shows one page at a time with swipe-to-turn navigation, and the
text can be enlarged from the reader menu: above the size that fits the screen
the page is dragged around itself, so the printed lines keep their widths.
Translation overlays and audio are not included in v1.

## Development

Requires Node.js and npm. Install dependencies, then fetch and build the Quran
data before starting Vite:

```sh
npm ci
npm run data:fetch
npm run data:build
npm run dev
```

The source cache is stored under `.cache/sources/`; generated `public/data/`
and `public/fonts/` are intentionally not committed. `data:fetch` verifies
cached files and reuses them when their pinned source and hash still match.

## Production build

```sh
npm run build
```

The `prebuild` hook fetches/verifies sources and generates the page chunks,
metadata, and fonts before Vite builds the app and service-worker precache.
That generation is skipped when nothing it reads has changed since the last clean
build, since it stamps the fetched source manifest and the pipeline's own files;
`npm run data:build:force` regenerates anyway.

`prebuild` also draws the PNG icons an installed app and an iOS home screen take
(`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`) from the mark in
`public/icons/icon.svg`, with `npm run icons:build`; `npm run dev` draws them
too, and they are generated rather than committed, like the Quran data.
The installed PWA precaches the Quran text, metadata, and all 604 page fonts.
The first visit/install must be online so the app and its precache can be
downloaded; subsequent reading and selection work offline.

## Deployment

The public build runs on Cloudflare Workers:

- https://quranmemoriser.adnanhodzic9090.workers.dev

`wrangler.jsonc` serves `dist/` as static assets, so a deploy is a production
build followed by `wrangler deploy` (Cloudflare's Git integration builds on
every push to `master`). GitHub Pages deploys separately on `v*` tags through
`.github/workflows/deploy-pages.yml`.

## Cross-device sync

Sync uses one Supabase project for the app, and every reader signs in with their
own email or Google account: signing in the first time creates that account, and
row-level security keeps each reader's rows to themselves. Set the project once:

1. Create a project at supabase.com and run
   `supabase/migrations/0001_progress.sql` in its SQL editor (tables, row-level
   security and the grants that let a signed-in reader reach them, and a private
   `recordings` bucket). Running the file again is safe: it only adds what is
   missing. Do this after the first sign-in too if the panel reports
   "permission denied for table progress_items".
2. Under Authentication → URL Configuration, set the Site URL to this app's URL and
   add `http://localhost:5173` as a redirect URL for local development, so a
   magic link returns to the app. The email provider is on by default; raise its
   rate limit with your own SMTP settings for regular use.
3. Google is optional and off by default. To offer it, create an OAuth client at
   Google Cloud Console → APIs & Services → Credentials → OAuth client ID → Web
   application, with `https://<your-project>.supabase.co/auth/v1/callback` as an
   authorized redirect URI, then paste its client ID and secret into Supabase under
   Authentication → Sign In / Providers → Google and enable it. The panel only
   shows the Google button once the project reports it enabled, and prints both
   addresses to register while it is off: the OAuth client's redirect URI and
   this app's own URL. Add the app's URL under Authentication → URL
   Configuration too, as the Site URL or a redirect URL.
4. Build with the project's URL and its **anon public** key, so readers only ever
   see a sign-in: add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to the
   site's build environment (Cloudflare: Workers & Pages → this app → Settings →
   Build → Variables and secrets), then redeploy. The anon key is the public one
   Supabase ships in every client; row-level security is what protects the rows.

Without those two variables the **Account and sync** card in the reader menu asks
for the project URL and anon key on that device instead, which is the way to try a
project without rebuilding.

## Checks

CI runs these on every push to `master` and on every pull request
(`.github/workflows/ci.yml`):

```sh
npm test
npm run check
npm run lint
```

The first two need no Quran data and finish in seconds; only `npm run test:e2e`
pays for the generated `public/data/` and `public/fonts/`.

Source URLs, pins, and validation rules are maintained in
`scripts/fetch-sources.ts` and `scripts/build-data.ts`.

## Audio word-timing attribution

Partial-word playback uses timing data from [quran-align](https://github.com/cpfair/quran-align),
by Collin Fair, release `2016-11-24`, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The bundled timings match 11 EveryAyah recordings: Alafasy, Al-Husary Murattal,
Al-Minshawi Murattal and Mujawwad, Abdul Basit Murattal and Mujawwad, Ash-Shaatree,
Hani Rifai, Al-Husary Muallim, Mohammad al-Tablaway, and ash-Shuraym. The pinned
archive's As-Sudais entry is invalid, so that reciter supports ayah playback only.
The archive also lacks usable word timings for one verse each in the Minshawi
Mujawwad and ash-Shuraym recordings; word-range playback reports those gaps rather
than guessing boundaries.
