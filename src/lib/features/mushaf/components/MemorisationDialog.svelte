<script lang="ts">
import type { SurahSummary } from "../../../domain/schemas"
import { coveragePercent, type CoverageReport } from "../model/memorisation-coverage"

interface Props {
  /** Whether the panel is on screen. */
  open: boolean
  /** The surah index, listed in mushaf order. */
  surahs: SurahSummary[]
  /** Learned coverage; null until the word index has loaded. */
  coverage: CoverageReport | null
  onClose: () => void
  /** Revise that surah's learned ranges, due ones first, on the page. */
  onPractise: (surah: number) => void
}

let { open, surahs, coverage, onClose, onPractise }: Props = $props()

const overall = $derived(coveragePercent(coverage?.overall) ?? 0)
const words = $derived(coverage?.overall ?? null)
/** Nothing learned yet, so the panel explains how a mark is made. */
const empty = $derived((coverage?.overall.memorised ?? 0) === 0)

function percentFor(surah: number): number {
  return coveragePercent(coverage?.bySurah.get(surah)) ?? 0
}

function onKeydown(event: KeyboardEvent): void {
  if (!open) return
  if (event.key === "Escape") {
    event.preventDefault()
    onClose()
  }
}

function go(surah: number): void {
  onPractise(surah)
  onClose()
}
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
  <div
    class="fixed inset-0 z-50 bg-transparent text-ink"
    role="dialog"
    aria-modal="true"
    aria-label="Memorisation progress"
  >
    <div class="absolute inset-0 bg-page" aria-hidden="true"></div>
    <div class="relative flex h-full flex-col">
      <header
        class="border-b border-hairline px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold tracking-tight">Memorisation</h2>
            <p class="mt-0.5 text-xs text-ink-muted">
              Learned words over the words printed in each surah
            </p>
          </div>
          <button
            class="rounded-lg p-2 text-ink-muted transition hover:bg-accent-soft hover:text-accent"
            onclick={onClose}
            aria-label="Close memorisation progress"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div class="mt-3 rounded-xl border border-hairline bg-bg px-4 py-3">
          <div class="flex items-baseline gap-2">
            <span class="text-3xl font-semibold tabular-nums">{overall}%</span>
            <span class="text-xs text-ink-muted">of the Qur’an learned</span>
          </div>
          {#if words}
            <p class="mt-1 text-xs text-ink-muted">{words.memorised} of {words.total} words</p>
          {/if}
          <div
            class="mt-2 h-1.5 overflow-hidden rounded-full bg-hairline"
            role="img"
            aria-label="Overall progress {overall} percent"
          >
            <span class="block h-full rounded-full bg-accent" style={`width: ${overall}%`}></span>
          </div>
        </div>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-3">
        {#if empty}
          <p class="px-3 py-4 text-xs leading-relaxed text-ink-muted">
            Select a passage on the mushaf, then tap <span class="font-semibold text-ink"
              >Learned</span
            >
            in the selection bar. Learned words are ruled on the page and counted here.
          </p>
        {/if}
        {#each surahs as surah (surah.surah)}
          {@const percent = percentFor(surah.surah)}
          <button
            class="block w-full rounded-xl px-3 py-2.5 text-left transition hover:bg-accent-soft"
            onclick={() => go(surah.surah)}
            aria-label="Revise {surah.name}, {percent} percent learned"
          >
            <span class="flex items-center gap-2">
              <span class="min-w-0 flex-1 truncate text-sm font-medium">
                <span class="tabular-nums text-ink-muted">{surah.surah}.</span>
                {surah.name}
              </span>
              <span
                class="shrink-0 text-xs tabular-nums text-ink-muted"
                class:font-semibold={percent > 0}
                class:text-accent={percent > 0}
              >
                {percent}%
              </span>
            </span>
            <span class="mt-1.5 block h-1 overflow-hidden rounded-full bg-hairline">
              <span class="block h-full rounded-full bg-accent" style={`width: ${percent}%`}></span>
            </span>
          </button>
        {/each}
      </div>
    </div>
  </div>
{/if}
