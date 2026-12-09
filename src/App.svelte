<!--
  Composition root: the repositories and the selection engine are created
  once here and handed to the reader as its environment.
-->
<script lang="ts">
import { onMount } from "svelte"
import { OfflineAudioRepository } from "./lib/features/audio/data/offline-audio-repository"
import { MemorisationRepository } from "./lib/features/memorisation/data/memorisation-repository"
import { PlanRepository } from "./lib/features/memorisation/data/plan-repository"
import { StruggleRepository } from "./lib/features/memorisation/data/struggle-repository"
import MushafReader from "./lib/features/mushaf/components/MushafReader.svelte"
import { BookmarkRepository } from "./lib/features/mushaf/data/bookmark-repository"
import { MushafRepository } from "./lib/features/mushaf/data/mushaf-repository"
import { PageFontRegistry, registerStaticFonts } from "./lib/features/mushaf/data/page-fonts"
import { SelectionEngine } from "./lib/features/mushaf/model/selection.svelte"
import {
  SyncSessionStore,
  SyncSettingsStore,
  SyncSnapshotStore,
} from "./lib/features/sync/data/sync-storage"
import { AuthEngine } from "./lib/features/sync/model/auth.svelte"
import { SyncEngine } from "./lib/features/sync/model/sync.svelte"
import UpdateBanner from "./lib/pwa/UpdateBanner.svelte"

const repository = new MushafRepository()
const bookmarks = new BookmarkRepository()
const memorisationRepository = new MemorisationRepository()
const planRepository = new PlanRepository()
const struggleRepository = new StruggleRepository()
const offlineAudio = new OfflineAudioRepository()
const fonts = new PageFontRegistry()
const selection = new SelectionEngine()
const context = repository.commandContext()

// The account and sync engine outlive the reader: the reader hands it its
// progress stores once they exist, and it exchanges them while signed in.
const auth = new AuthEngine(new SyncSettingsStore(), new SyncSessionStore())
const sync = new SyncEngine({ auth, snapshot: new SyncSnapshotStore() })
auth.onSignedIn = () => void sync.syncNow()

// A sign-in redirect is finished on load, and coming back online is the moment
// progress that waited offline can travel.
onMount(() => {
  void auth.init().then(() => sync.syncNow())
  const online = () => void sync.syncNow()
  window.addEventListener("online", online)
  return () => window.removeEventListener("online", online)
})

// The basmalah band and the surah names are drawn on most pages; their
// typefaces are small and live for the session.
registerStaticFonts()
</script>

<svelte:boundary>
  <MushafReader
    {repository}
    {bookmarks}
    {memorisationRepository}
    {planRepository}
    {struggleRepository}
    {fonts}
    {selection}
    {offlineAudio}
    {context}
    {sync}
  />
  {#snippet failed(error, reset)}
    <div class="p-4 text-sm text-ink">
      <p class="font-semibold">The reader stopped on an error</p>
      <p class="mt-2 break-words font-mono text-xs text-red-800">
        {error instanceof Error ? error.message : String(error)}
      </p>
      <button
        type="button"
        class="mt-3 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white"
        onclick={reset}
      >
        Try again
      </button>
    </div>
  {/snippet}
</svelte:boundary>
<UpdateBanner />
