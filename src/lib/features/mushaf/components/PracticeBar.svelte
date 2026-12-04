<!--
  The review bar: one learned range at a time, recalled with the page in front
  of the reader. The words stay veiled until revealed; grading moves on.

  The reader can record their own recitation while the words are hidden, then
  play it back beside the revealed text and hear where it went wrong.

  It sits under the toolbar rather than over the bottom edge, which the
  selection dock and the recitation player already share.
-->
<script lang="ts">
import type { PracticeRecorder } from "../model/practice-recorder.svelte"
import type { ReaderPractice } from "../model/reader-practice.svelte"

interface Props {
  practice: ReaderPractice
  /** The reader's own voice for the current range. */
  recorder: PracticeRecorder
  /** The current range in words: "Al-Fatihah 1:1–7". */
  label: string
  /** Start or stop capturing; the reader silences the reciter first. */
  onRecord: () => void
  /** Revealing finishes a capture before the text appears. */
  onReveal: () => void
  /** Recitation and the reader's voice never run together. */
  onRecite: (enabled: boolean) => void
}

let { practice, recorder, label, onRecord, onReveal, onRecite }: Props = $props()

const recording = $derived(recorder.state === "recording")
const seconds = $derived((recorder.durationMs / 1000).toFixed(1))
const actionClass =
  "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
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
        class={actionClass}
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
        onclick={onReveal}
        aria-label="Reveal the range"
      >
        Reveal
      </button>
    {/if}

    {#if recorder.supported}
      <button
        type="button"
        class={actionClass}
        class:text-red-700={recording}
        onclick={onRecord}
        aria-label={recording ? "Stop recording" : "Record my recitation"}
        aria-pressed={recording}
        title={recording ? "Stop and keep this attempt" : "Record yourself reciting"}
      >
        <span
          class="h-2 w-2 rounded-full {recording ? 'animate-pulse bg-red-600' : 'bg-red-600/60'}"
          aria-hidden="true"
        ></span>
        {recording ? "Stop" : recorder.hasRecording ? "Re-record" : "Record"}
      </button>
    {/if}

    {#if recorder.hasRecording}
      <button
        type="button"
        class={actionClass}
        onclick={() => recorder.togglePlayback()}
        aria-label={recorder.playing ? "Pause my recitation" : "Play my recitation"}
        title="Listen to your own recitation"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          {#if recorder.playing}
            <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"></path>
          {:else}
            <path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5z"></path>
          {/if}
        </svg>
        Mine <span class="tabular-nums opacity-70">{seconds}s</span>
      </button>
    {/if}

    <button
      type="button"
      class={actionClass}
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
      onclick={() => onRecite(!practice.recite)}
    >
      Recite
    </button>
    <button
      type="button"
      class={actionClass}
      onclick={() => practice.end()}
      aria-label="End practice"
    >
      End
    </button>

    {#if recorder.error}
      <span class="w-full text-[11px] text-red-700" role="status">{recorder.error}</span>
    {/if}
  </section>
{/if}
