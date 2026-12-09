<!--
  The reader's toolbar band: theme, the current surah chip, and the menu that
  holds the day's plan and the reader's panels. It is presentational: every
  action is a callback.

  The band floats over the page, so the whole window's height goes to the mushaf.
  Only the buttons take pointer events: the paper around them stays tappable, and
  the surah pill covering the page's first line is intended. Taps on a button
  bubble to the band, which keeps the controls up.
-->
<script lang="ts">
import type { SurahSummary } from "../../../domain/schemas"
import type { SyncEngine } from "../../sync/model/sync.svelte"
import ReaderMenu from "./ReaderMenu.svelte"

interface Props {
  /** The controls are up rather than idle-hidden. */
  visible: boolean
  /** A dialog owns the screen, so the band's buttons step aside. */
  blocked: boolean
  /** The surah on screen, or null until the index loads. */
  surah: SurahSummary | null
  /** The account and sync engine, for the menu's panel. */
  sync: SyncEngine
  juz: number | null
  hizb: number | null
  menuOpen: boolean
  /** Reading activity keeps the controls up. */
  onReveal: () => void
  onTheme: () => void
  onOpenNav: () => void
  onOpenMenu: () => void
  onCloseMenu: () => void
  onOpenOfflineAudio: () => void
  onOpenPlan: () => void
  planSummary: string
  memorisationVisible: boolean
  onToggleMemorisation: (visible: boolean) => void
}

let {
  visible,
  blocked,
  surah,
  sync,
  juz,
  hizb,
  menuOpen,
  onReveal,
  onTheme,
  onOpenNav,
  onOpenMenu,
  onCloseMenu,
  onOpenOfflineAudio,
  onOpenPlan,
  planSummary,
  memorisationVisible,
  onToggleMemorisation,
}: Props = $props()
</script>

<div
  data-reader-toolbar
  role="group"
  aria-label="Reader controls"
  class="pointer-events-none absolute inset-x-0 top-0 z-30 grid h-[calc(3.5rem_+_env(safe-area-inset-top))] grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center gap-x-1 px-2 pt-[env(safe-area-inset-top)]"
  onpointerdown={onReveal}
  onpointermove={onReveal}
>
  {#if !blocked && visible}
    <button
      type="button"
      class="pointer-events-auto col-start-1 flex h-10 w-10 items-center justify-center justify-self-start rounded-full border border-hairline bg-surface/95 text-ink-muted shadow-sm backdrop-blur-md transition hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onclick={onTheme}
      aria-label="Change theme"
      title="Change theme"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="4.2"></circle>
        <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"></path>
      </svg>
    </button>
  {/if}

  {#if !blocked && visible && surah}
    <button
      type="button"
      class="pointer-events-auto col-start-2 flex h-10 w-fit min-w-0 max-w-full items-center justify-self-center gap-2 overflow-hidden rounded-full border border-hairline bg-surface/95 px-3 text-sm font-medium text-ink shadow-sm backdrop-blur-md transition hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onclick={onOpenNav}
      aria-label="Current surah: {surah.name}{juz ? `, Juz ${juz}` : ""}{hizb ? `, Hizb ${hizb}` : ""}. Open navigation"
      aria-haspopup="dialog"
      title="Go to surah, page, juz, or hizb"
    >
      {#if juz}
        <span class="shrink-0 text-xs text-ink-muted tabular-nums">Juz {juz}</span>
      {/if}
      <span class="min-w-0 truncate text-center text-sm font-semibold">
        <span class="tabular-nums text-ink-muted">{surah.surah}.</span>
        {surah.name}
      </span>
      {#if hizb}
        <span class="shrink-0 text-xs text-ink-muted tabular-nums">Hizb {hizb}</span>
      {/if}
      <svg
        class="h-4 w-4 shrink-0 text-ink-muted"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m6 9 6 6 6-6"></path>
      </svg>
    </button>
  {:else if !blocked && !visible && surah}
    <button
      type="button"
      class="pointer-events-auto col-start-2 flex h-11 w-11 items-center justify-center justify-self-center rounded-full text-ink-muted/50 transition hover:bg-accent-soft hover:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onclick={onReveal}
      onpointerdown={(event) => event.stopPropagation()}
      onpointermove={(event) => event.stopPropagation()}
      aria-label="Show reader controls"
      title="Show reader controls"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="5" cy="12" r="1.7"></circle>
        <circle cx="12" cy="12" r="1.7"></circle>
        <circle cx="19" cy="12" r="1.7"></circle>
      </svg>
    </button>
  {/if}

  <ReaderMenu
    open={menuOpen}
    visible={visible && !blocked}
    {sync}
    onClose={onCloseMenu}
    onOpen={onOpenMenu}
    onOpenOfflineAudio={onOpenOfflineAudio}
    onOpenPlan={onOpenPlan}
    {planSummary}
    {memorisationVisible}
    {onToggleMemorisation}
  />
</div>
