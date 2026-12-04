<!--
  The review bar: one learned range at a time, recalled with the page in front
  of the reader. The words stay veiled until revealed; grading moves on.

  It sits under the toolbar rather than over the bottom edge, which the
  selection dock and the recitation player already share.
-->
<script lang="ts">
import type { ReaderPractice } from "../model/reader-practice.svelte"

interface Props {
  practice: ReaderPractice
  /** The current range in words: "Al-Fatihah 1:1–7". */
  label: string
}

let { practice, label }: Props = $props()
</script>

{#if practice.active}
  <section
    aria-label="Review practice"
    class="mx-2 mb-1 flex flex-wrap items-center gap-1.5 rounded-xl border border-hairline bg-surface-raised/95 px-2.5 py-2 shadow-sm backdrop-blur-md"
  >
    <span
      class="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold tracking-wide text-accent uppercase"
      >Review</span
    >
    <span class="shrink-0 text-xs tabular-nums text-ink-muted"
      >{practice.position}/{practice.size}</span
    >
    <span class="min-w-0 flex-1 truncate text-sm font-medium" title={label}>{label}</span>

    {#if practice.revealed}
      <button
        type="button"
        class="inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={() => practice.grade("learning")}
        aria-label="Still learning"
        title="Review this range again tomorrow"
      >
        Again
      </button>
      <button
        type="button"
        class="inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-white transition hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={() => practice.grade("solid")}
        aria-label="Mark as solid"
        title="Next review in a week"
      >
        Solid
      </button>
    {:else}
      <button
        type="button"
        class="inline-flex min-h-9 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-white transition hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={() => practice.reveal()}
        aria-label="Reveal the range"
      >
        Reveal
      </button>
    {/if}

    <button
      type="button"
      class="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onclick={() => practice.skip()}
      aria-label="Skip this range"
    >
      Skip
    </button>
    <button
      type="button"
      role="switch"
      aria-checked={practice.recite}
      aria-label="Recite while hidden"
      class="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent {practice.recite
        ? 'bg-accent-soft text-accent'
        : 'text-ink-muted hover:bg-accent-soft hover:text-ink'}"
      onclick={() => practice.setRecite(!practice.recite)}
    >
      Recite
    </button>
    <button
      type="button"
      class="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onclick={() => practice.end()}
      aria-label="End practice"
    >
      End
    </button>
  </section>
{/if}
