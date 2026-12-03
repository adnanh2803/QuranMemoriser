<!-- Compact recitation dock; expanded details keep less-used controls out of the reading area. -->
<script lang="ts">
import type { SurahSummary } from "../../../domain/schemas"
import type { SelectionEngine } from "../../mushaf/model/selection.svelte"
import { RECITERS } from "../data/audio-repository"
import { WORD_PLAYBACK_LABEL } from "../data/word-timings"
import type { AudioPlayer } from "../model/player.svelte"
import { selectionSummary } from "../model/selection-playback"

interface Props {
  player: AudioPlayer
  surahs: SurahSummary[]
  selection: SelectionEngine
  followRecitation: boolean
  onFollowRecitationChange: (enabled: boolean) => void
}

let { player, surahs, selection, followRecitation, onFollowRecitationChange }: Props = $props()
let expanded = $state(false)
let hidden = $state(false)
let hideTimer: ReturnType<typeof setTimeout> | null = null

const AUTO_HIDE_DELAY_MS = 5000

function scheduleAutoHide(): void {
  if (hideTimer !== null) clearTimeout(hideTimer)
  hideTimer = null
  if (!player.playing || hidden) return
  hideTimer = setTimeout(() => {
    hidden = true
    hideTimer = null
  }, AUTO_HIDE_DELAY_MS)
}

$effect(() => {
  if (player.playing && !hidden) {
    scheduleAutoHide()
  } else if (hideTimer !== null) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  return () => {
    if (hideTimer !== null) {
      clearTimeout(hideTimer)
      hideTimer = null
    }
  }
})

const playbackRates = [0.75, 0.9, 1, 1.1, 1.25, 1.5] as const

const sourceDescription = $derived.by(() => {
  const source = player.source
  if (source === null) return ""
  if (source.kind !== "selection") return source.label
  const summary = selection.run === null
    ? source.label.replace(/ selected$/i, "")
    : selectionSummary(selection)
  return `Selection · ${summary}`
})

const label = $derived.by(() => {
  const track = player.current
  if (track === null) return ""
  return surahs.find((item) => item.surah === track.surah)?.name ?? `Surah ${track.surah}`
})

const repeatLabel = $derived.by(() => {
  if (player.repeatMode === "off") return "Off"
  if (player.repeatMode === "track") return "This ayah"
  return player.source?.kind === "selection" ? "Selection" : "Playlist"
})

function cycleRepeatMode(): void {
  const next = player.repeatMode === "off"
    ? "track"
    : player.repeatMode === "track"
      ? "playlist"
      : "off"
  player.setRepeatMode(next)
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const whole = Math.floor(seconds)
  const minutes = Math.floor(whole / 60)
  return `${minutes}:${String(whole % 60).padStart(2, "0")}`
}
</script>

{#if player.active}
  {#if hidden}
    <button
      type="button"
      class="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full text-accent transition hover:scale-110 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:bottom-[max(1rem,env(safe-area-inset-bottom))]"
      onclick={() => (hidden = false)}
      aria-label="Show recitation player"
      title="Show recitation player"
    >
      <svg
        class="player-wave"
        class:player-wave-playing={player.playing}
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <rect class="player-wave__bar" x="3" y="10" width="2.5" height="10" rx="1.25"></rect>
        <rect class="player-wave__bar" x="7" y="6" width="2.5" height="14" rx="1.25"></rect>
        <rect class="player-wave__bar" x="11" y="3" width="2.5" height="17" rx="1.25"></rect>
        <rect class="player-wave__bar" x="15" y="7" width="2.5" height="13" rx="1.25"></rect>
        <rect class="player-wave__bar" x="19" y="11" width="2.5" height="9" rx="1.25"></rect>
      </svg>
    </button>
  {:else}
  <section
    onpointerdown={scheduleAutoHide}
    data-player-mode={expanded ? "expanded" : "compact"}
    class="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-1/2 grid max-h-[calc(100dvh-3rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-[min(48rem,calc(100vw-1rem))] -translate-x-1/2 gap-2 overflow-y-auto overscroll-contain rounded-2xl border border-hairline/60 bg-surface-raised/95 p-3 shadow-xl backdrop-blur-md sm:bottom-[max(1rem,env(safe-area-inset-bottom))]"
    aria-label="Recitation player"
  >
    <div class="flex min-w-0 items-center gap-2">
      <div class="min-w-0 flex-1">
        <div data-track-heading class="flex min-w-0 items-center gap-2">
          <span class="min-w-0 flex-1 truncate text-sm font-semibold text-ink">{label}</span>
          <span data-track-count class="ml-auto shrink-0 rounded-full bg-bg px-1.5 py-0.5 text-[10px] tabular-nums text-ink-muted">{player.index + 1} / {player.tracks.length}</span>
        </div>
        <div data-track-details class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-ink-muted">
          <span class="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium tabular-nums text-accent">Ayah {player.current?.ayah}</span>
          <span class="min-w-0 truncate" title={player.error ?? player.reciter.label}>{player.error ?? player.reciter.label}</span>
          {#if sourceDescription}
            <span class="inline-flex max-w-[70%] min-w-0 truncate rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent" title={sourceDescription}>{sourceDescription}</span>
          {/if}
        </div>
      </div>
      <button
        type="button"
        class={followRecitation
          ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent transition hover:bg-accent/15"
          : "flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline text-ink-muted transition hover:bg-accent-soft hover:text-accent"}
        onclick={() => onFollowRecitationChange(!followRecitation)}
        aria-label="Follow recitation"
        aria-pressed={followRecitation}
        title="Follow the playing ayah in the Mushaf"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="6.5"></circle>
          <circle cx="12" cy="12" r="2"></circle>
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path>
        </svg>
      </button>
      <button
        type="button"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-ink"
        onclick={() => (expanded = !expanded)}
        aria-label={expanded ? "Collapse player details" : "Expand player details"}
        aria-expanded={expanded}
        title={expanded ? "Hide player details" : "Show player details"}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          {#if expanded}
            <path d="m18 15-6-6-6 6"></path>
          {:else}
            <path d="m6 9 6 6 6-6"></path>
          {/if}
        </svg>
      </button>
      <button
        type="button"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-ink"
        onclick={() => (hidden = true)}
        aria-label="Hide recitation player"
        title="Hide recitation player"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M5 12h14"></path>
        </svg>
      </button>
      <button
        type="button"
        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-ink"
        onclick={() => player.stop()}
        aria-label="Stop recitation"
        title="Stop recitation"
      >
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12"></path>
        </svg>
      </button>
    </div>

    <div class="flex min-w-0 items-center gap-2">
      <div class="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-accent-soft hover:text-ink disabled:opacity-30"
          onclick={() => player.prev()}
          disabled={player.index <= 0}
          aria-label="Previous ayah"
          title="Previous ayah"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 5 9 12l10 7V5zM5 5v14"></path></svg>
        </button>
        {#if expanded}
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold tabular-nums text-ink-muted transition hover:bg-accent-soft hover:text-ink"
            onclick={() => player.seekBy(-10)}
            aria-label="Back 10 seconds"
            title="Back 10 seconds"
          >−10</button>
        {/if}
        <button
          type="button"
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent text-white shadow-md transition hover:brightness-105 active:scale-95"
          onclick={() => player.toggle()}
          aria-label={player.playing ? "Pause" : "Play"}
        >
          {#if player.loading}
            <span class="block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"></span>
          {:else if player.playing}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg>
          {:else}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5z"></path></svg>
          {/if}
        </button>
        {#if expanded}
          <button
            type="button"
            class="flex h-9 w-9 items-center justify-center rounded-lg text-xs font-semibold tabular-nums text-ink-muted transition hover:bg-accent-soft hover:text-ink"
            onclick={() => player.seekBy(10)}
            aria-label="Forward 10 seconds"
            title="Forward 10 seconds"
          >+10</button>
        {/if}
        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg text-ink-muted transition hover:bg-accent-soft hover:text-ink disabled:opacity-30"
          onclick={() => player.next()}
          disabled={player.index >= player.tracks.length - 1}
          aria-label="Next ayah"
          title="Next ayah"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 5 10 7-10 7V5zM19 5v14"></path></svg>
        </button>
      </div>
      <div class="min-w-0 flex-1">
        <div class="mb-0.5 flex items-center justify-between text-[10px] tabular-nums text-ink-muted">
          <span>{formatTime(player.elapsed)}</span>
          <span>{formatTime(player.playDuration)}</span>
        </div>
        <input
          class="h-1.5 w-full cursor-pointer accent-accent disabled:cursor-default disabled:opacity-40"
          type="range"
          min="0"
          max="1"
          step="0.001"
          value={player.progress}
          oninput={(event) => player.seekFraction(Number(event.currentTarget.value))}
          disabled={player.duration <= 0}
          aria-label="Seek within recitation"
        />
      </div>
    </div>

    {#if expanded}
      <div class="grid gap-2 border-t border-hairline pt-2">
        <div class="flex items-end gap-2">
          <label class="min-w-0 flex-1 text-[10px] font-medium uppercase tracking-wide text-ink-muted">
            Speed
            <select
              class="mt-1 block h-9 w-full rounded-lg border border-hairline bg-bg px-2 py-1.5 text-sm normal-case tracking-normal text-ink outline-none focus:border-accent"
              value={player.playbackRate}
              onchange={(event) => player.setPlaybackRate(Number(event.currentTarget.value))}
              aria-label="Playback speed"
            >
              {#each playbackRates as speed (speed)}
                <option value={speed}>{speed}×</option>
              {/each}
            </select>
          </label>
          <div class="flex shrink-0 flex-col items-center">
            <span class="text-[10px] font-medium uppercase tracking-wide text-ink-muted">Repeat</span>
            <button
              type="button"
              class={player.repeatMode === "off"
                ? "relative mt-1 flex h-9 w-9 items-center justify-center rounded-lg border border-hairline bg-bg text-ink-muted shadow-sm transition hover:border-accent/30 hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                : "relative mt-1 flex h-9 w-9 items-center justify-center rounded-lg border border-accent/30 bg-accent-soft text-accent shadow-sm transition hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"}
              onclick={cycleRepeatMode}
              aria-label={`Repeat mode: ${repeatLabel}`}
              aria-pressed={player.repeatMode !== "off"}
              title={`Repeat: ${repeatLabel}. Tap to change`}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14 1v2a3 3 0 0 1-3 3H3"></path>
              </svg>
              {#if player.repeatMode === "track"}
                <span class="absolute -right-0.5 -top-0.5 rounded bg-surface-raised px-0.5 text-[8px] font-bold leading-none">1</span>
              {/if}
            </button>
          </div>
        </div>
        <label class="min-w-0 text-[10px] font-medium uppercase tracking-wide text-ink-muted">
          Reciter
          <select
            class="mt-1 block h-9 w-full rounded-lg border border-hairline bg-bg px-2 py-1.5 text-sm normal-case tracking-normal text-ink outline-none focus:border-accent"
            value={player.reciterId}
            onchange={(event) => player.setReciter(event.currentTarget.value)}
            aria-label="Reciter"
          >
            {#each RECITERS as reciter (reciter.id)}
              <option value={reciter.id}>{reciter.label}</option>
            {/each}
          </select>
          <span
            class="mt-1 flex min-h-3 items-center justify-between gap-1 text-[10px] font-normal normal-case tracking-normal text-ink-muted"
            aria-live="polite"
          >
            {#if player.timingStatus === "loading"}
              Checking {WORD_PLAYBACK_LABEL.toLowerCase()}…
            {:else if player.timingStatus === "ready"}
              {WORD_PLAYBACK_LABEL} ready
            {:else if player.timingStatus === "unavailable"}
              Whole ayahs only
            {:else}
              Word playback check failed
              <button
                type="button"
                class="pointer-events-auto rounded px-1 font-semibold text-accent hover:bg-accent-soft"
                onclick={() => player.reloadTimings()}
              >
                Retry
              </button>
            {/if}
          </span>
        </label>
      </div>
    {/if}
  </section>
  {/if}
{/if}

<style>
  .player-wave__bar {
    transform-box: fill-box;
    transform-origin: center bottom;
  }

  .player-wave-playing .player-wave__bar {
    animation: player-wave-motion 720ms ease-in-out infinite;
  }

  .player-wave-playing .player-wave__bar:nth-child(1) {
    animation-delay: -420ms;
    animation-duration: 560ms;
  }

  .player-wave-playing .player-wave__bar:nth-child(2) {
    animation-delay: -180ms;
    animation-duration: 740ms;
  }

  .player-wave-playing .player-wave__bar:nth-child(3) {
    animation-delay: -530ms;
    animation-duration: 500ms;
  }

  .player-wave-playing .player-wave__bar:nth-child(4) {
    animation-delay: -90ms;
    animation-duration: 680ms;
  }

  .player-wave-playing .player-wave__bar:nth-child(5) {
    animation-delay: -350ms;
    animation-duration: 820ms;
  }

  @keyframes player-wave-motion {
    0%,
    100% {
      transform: scaleY(0.28);
    }

    50% {
      transform: scaleY(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .player-wave-playing .player-wave__bar {
      animation: none;
    }
  }
</style>
