<script lang="ts">
import SyncPanel from "../../sync/components/SyncPanel.svelte"
import type { SyncEngine } from "../../sync/model/sync.svelte"
import AppMark from "./AppMark.svelte"

interface Props {
  open: boolean
  visible: boolean
  /** The account and sync engine, for the panel at the bottom of the menu. */
  sync: SyncEngine
  onClose: () => void
  onOpen: () => void
  onOpenOfflineAudio: () => void
  onOpenPlan: () => void
  /** One line summarising the day: streak, due count, new portion. */
  planSummary: string
  /** Whether learned runs are ruled on the mushaf sheet. */
  memorisationVisible: boolean
  onToggleMemorisation: (visible: boolean) => void
}

let {
  open,
  visible,
  sync,
  onClose,
  onOpen,
  onOpenOfflineAudio,
  onOpenPlan,
  planSummary,
  memorisationVisible,
  onToggleMemorisation,
}: Props = $props()

let syncOpen = $state(false)
</script>

<!-- The menu's own surfaces take pointer events out of the floating band. -->
<header
  id="reader-menu"
  class={open ? "pointer-events-auto fixed inset-0 z-40 overflow-y-auto bg-transparent" : "hidden"}
>
  {#if open}
    <div class="relative flex min-h-full flex-col gap-y-4 bg-page px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
      <div class="flex w-full min-w-0 items-center gap-3">
        <AppMark class="h-11 w-11 shrink-0 shadow-sm" />
        <div class="min-w-0 flex-1">
          <div class="text-[1.05rem] font-semibold tracking-tight text-ink">Qur’an Memoriser</div>
        </div>
        <button
          class="flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-accent"
          onclick={onClose}
          aria-label="Close menu"
          title="Close menu"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 6 6 18M6 6l12 12"></path>
          </svg>
        </button>
      </div>

      <button
        class="flex w-full items-center gap-3 rounded-2xl border border-hairline bg-bg px-3 py-3 text-left shadow-sm transition hover:border-accent/30 hover:bg-accent-soft"
        onclick={onOpenPlan}
        aria-label="Open Hifz"
      >
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9.5 4.5a3 3 0 0 0-3 3v.4A3 3 0 0 0 4.5 11a3 3 0 0 0 1.5 2.6A3 3 0 0 0 6.5 19a3 3 0 0 0 3 .5V4.5z"></path>
            <path d="M14.5 4.5a3 3 0 0 1 3 3v.4A3 3 0 0 1 19.5 11a3 3 0 0 1-1.5 2.6A3 3 0 0 1 17.5 19a3 3 0 0 1-3 .5V4.5z"></path>
          </svg>
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium">Hifz</span>
          <span data-plan-summary class="block truncate text-xs text-ink-muted">{planSummary}</span>
        </span>
        <svg class="shrink-0 text-ink-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6"></path>
        </svg>
      </button>

      <button
        class="flex w-full items-center gap-3 rounded-2xl border border-hairline bg-bg px-3 py-3 text-left shadow-sm transition hover:border-accent/30 hover:bg-accent-soft"
        onclick={onOpenOfflineAudio}
        aria-label="Open download recitations"
      >
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 4v11"></path>
            <path d="m7.5 10.5 4.5 4.5 4.5-4.5"></path>
            <path d="M5 19h14"></path>
          </svg>
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium">Download recitations</span>
          <span class="block text-xs text-ink-muted">Choose a surah and the reciters to save on this device</span>
        </span>
        <svg class="shrink-0 text-ink-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6"></path>
        </svg>
      </button>

      <button
        class="flex w-full items-center gap-3 rounded-2xl border border-hairline bg-bg px-3 py-3 text-left shadow-sm transition hover:border-accent/30 hover:bg-accent-soft"
        role="switch"
        aria-checked={memorisationVisible}
        onclick={() => onToggleMemorisation(!memorisationVisible)}
      >
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"></path>
            <circle cx="12" cy="12" r="3"></circle>
          </svg>
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium">Show learned marks</span>
          <span class="block text-xs text-ink-muted">Rule memorised passages on the page</span>
        </span>
        <span
          class="relative h-6 w-10 shrink-0 rounded-full transition-colors {memorisationVisible ? 'bg-accent' : 'bg-hairline'}"
          aria-hidden="true"
        >
          <span
            class="absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-surface shadow transition-transform {memorisationVisible ? 'translate-x-4' : ''}"
          ></span>
        </span>
      </button>

      <button
        class="flex w-full items-center gap-3 rounded-2xl border border-hairline bg-bg px-3 py-3 text-left shadow-sm transition hover:border-accent/30 hover:bg-accent-soft"
        onclick={() => {
          onClose()
          syncOpen = true
        }}
        aria-label="Open account and sync"
      >
        <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="8.5" r="3.5"></circle>
            <path d="M5 20a7 7 0 0 1 14 0"></path>
          </svg>
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium">Account and sync</span>
          <span class="block truncate text-xs text-ink-muted">
            {sync.auth.signedIn ? (sync.auth.email ?? "Signed in") : "Keep progress across your devices"}
          </span>
        </span>
        <svg class="shrink-0 text-ink-muted" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m9 6 6 6-6 6"></path>
        </svg>
      </button>
    </div>
  {/if}
</header>

<SyncPanel open={syncOpen} {sync} onClose={() => (syncOpen = false)} />

{#if !open && visible}
  <button
    type="button"
    class="pointer-events-auto col-start-3 flex h-10 w-10 items-center justify-center justify-self-end rounded-full border border-hairline bg-surface/95 text-ink-muted shadow-sm backdrop-blur-md transition hover:bg-accent-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    onclick={onOpen}
    aria-label="Show controls"
    aria-expanded={open}
    aria-controls="reader-menu"
    title="Show controls"
  >
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h16"></path>
      <circle cx="8" cy="6" r="2" fill="currentColor" stroke="none"></circle>
      <circle cx="16" cy="12" r="2" fill="currentColor" stroke="none"></circle>
      <circle cx="10" cy="18" r="2" fill="currentColor" stroke="none"></circle>
    </svg>
  </button>
{/if}
