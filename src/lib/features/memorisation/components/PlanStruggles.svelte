<!--
  The words the reader stumbles on: each spot named by its verse and words, how
  long it has waited for a check, and the button that starts a sitting over them.

  The spots come from the selection dock and stay on this device, so the panel
  only lists them; bringing one on screen, dropping one and starting the sitting
  are callbacks to the reader. They are ruled on the page like a bookmark, so
  the menu's learned marks toggle leaves them alone.
-->
<script lang="ts">
import type { SelectionRun, SurahSummary } from "../../../domain/schemas"
import { runVersesLabel } from "../../mushaf/model/reader-helpers"
import { type Struggle, struggleKey } from "../data/struggle-repository"
import { daysBetween } from "../model/plan-dates"

interface Props {
  struggles: Struggle[]
  surahs: SurahSummary[]
  today: string
  /** Start a sitting over every spot in the list. */
  onCheck: () => void
  /** Bring one spot on screen, selected in the page's ink. */
  onShow: (run: SelectionRun) => void
  /** Drop a spot from the list. */
  onForget: (run: SelectionRun) => void
}

let { struggles, surahs, today, onCheck, onShow, onForget }: Props = $props()

/** "Al-Baqarah 2:255 · word 4", or "words 4–6" for a marked phrase. */
function spotLabel(struggle: Struggle): string {
  const verses = runVersesLabel(surahs, struggle)
  const from = struggle.start.word
  const to = struggle.end.word
  return from === to ? `${verses} · word ${from}` : `${verses} · words ${from}–${to}`
}

/** "marked today", "marked 3 days ago" for when a spot was saved. */
function markedWhen(markedOn: string): string {
  const days = daysBetween(markedOn, today)
  if (days <= 0) return "marked today"
  return days === 1 ? "marked yesterday" : `marked ${days} days ago`
}
</script>

<section
  class="mt-3 rounded-xl border border-hairline bg-bg px-4 py-3"
  aria-label="Words you struggle with"
>
  <div class="flex items-baseline justify-between gap-2">
    <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">
      Words you struggle with
    </p>
    {#if struggles.length > 0}
      <button
        type="button"
        class="shrink-0 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={onCheck}
        aria-label="Check the words you struggle with"
      >
        Check ({struggles.length})
      </button>
    {/if}
  </div>
  {#if struggles.length === 0}
    <p class="mt-2 text-xs leading-relaxed text-ink-muted">
      Select the words you stumble on and tap Struggle in the selection dock; they wait here to be
      checked.
    </p>
  {:else}
    <ul class="mt-1">
      {#each struggles as struggle (struggleKey(struggle))}
        <li
          class="flex items-center justify-between gap-2 border-b border-hairline/70 py-1.5 last:border-0"
        >
          <button
            type="button"
            class="min-w-0 flex-1 truncate text-left text-sm text-ink transition hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            onclick={() => onShow(struggle)}
            aria-label="Go to {spotLabel(struggle)}"
          >
            {spotLabel(struggle)}
          </button>
          <span class="shrink-0 text-[11px] text-ink-muted">{markedWhen(struggle.markedOn)}</span>
          <button
            type="button"
            class="shrink-0 rounded-lg p-1 text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            onclick={() => onForget(struggle)}
            aria-label="Forget this struggle"
            title="Forget this struggle"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="m7 7 10 10M17 7 7 17"></path>
            </svg>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
