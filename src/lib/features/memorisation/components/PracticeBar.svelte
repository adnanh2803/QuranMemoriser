<!--
  The review bar, one step at a time: Listen (when listening first is on),
  Recite, Check. Each step names what to do, with its icon, shows the primary
  action for it, and keeps the secondary actions in one quiet group.

  The words stay veiled until Reveal; grading happens in Check. Both steps can
  step back to the one before, so a range that went wrong is recited again.
  The bar floats in the dock frame, which drags it to a freer spot and folds it
  into a pill, so it never has to keep much of the mushaf.
-->
<script lang="ts">
import type { MarkGrade } from "../data/memorisation-repository"
import type { PracticeRecorder } from "../model/practice-recorder.svelte"
import type { PracticeSummary, ReaderPractice } from "../model/reader-practice.svelte"
import {
  currentStep,
  PRACTICE_STEP_LABEL,
  type PracticeStep,
  practiceSteps,
  stepGuidance,
} from "../model/practice-steps"
import PracticeDockFrame from "./PracticeDockFrame.svelte"
import PracticeIcon from "./PracticeIcon.svelte"

interface Props {
  practice: ReaderPractice
  /** The reader's own voice for the current range. */
  recorder: PracticeRecorder
  /** The current range in words: "Al-Fatihah 1:1–7". */
  label: string
  /** Play the range through the reciter; the reader silences the recorder first. */
  onListen: () => void
  /** Start or stop capturing; the reader silences the reciter first. */
  onRecord: () => void
  /** Revealing finishes a capture before the text appears. */
  onReveal: () => void
  /** Recitation and the reader's voice never run together. */
  onRecite: (enabled: boolean) => void
}

let { practice, recorder, label, onListen, onRecord, onReveal, onRecite }: Props = $props()

const steps = $derived(practiceSteps(practice.recite))
/** A learning sitting shows the range and one Learned action, with no steps. */
const learning = $derived(practice.mode === "learn")
const step = $derived<PracticeStep>(
  currentStep({
    listenFirst: practice.recite,
    listened: practice.listened,
    revealed: practice.revealed,
  }),
)
const recording = $derived(recorder.state === "recording")
const seconds = $derived((recorder.durationMs / 1000).toFixed(1))

/** The grades in the Check step, worst to best. */
const GRADES: { grade: MarkGrade; label: string }[] = [
  { grade: "needs-work", label: "Needs work" },
  { grade: "good", label: "Good" },
  { grade: "solid", label: "Solid" },
]

/** What the finished sitting did: "6 checked · 3 solid, 2 good, 1 needs work". */
function summaryLine(summary: PracticeSummary | null): string {
  if (summary === null) return ""
  const checked = GRADES.reduce((total, item) => total + summary.checked[item.grade], 0)
  if (checked === 0) return `${summary.learned} learned`
  const counts = GRADES.filter((item) => summary.checked[item.grade] > 0)
    .map((item) => `${summary.checked[item.grade]} ${item.label.toLowerCase()}`)
    .join(", ")
  return `${checked} checked · ${counts}`
}

const primary =
  "inline-flex min-h-10 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-white transition hover:opacity-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
const secondary =
  "inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

function stepState(target: PracticeStep): "done" | "current" | "todo" {
  const order = steps.indexOf(target)
  const at = steps.indexOf(step)
  if (order < at) return "done"
  if (order === at) return "current"
  return "todo"
}
</script>

{#snippet back(target: string)}
  <button
    type="button"
    class="flex h-10 w-9 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    onclick={() => practice.back()}
    aria-label={target}
    title={target}
  >
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7"></path>
    </svg>
  </button>
{/snippet}

{#snippet takePlayer()}
  <button
    type="button"
    class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    onclick={() => recorder.togglePlayback()}
    aria-label={recorder.playing ? "Pause my recitation" : "Play my recitation"}
    title={recorder.playing ? "Pause my recitation" : `Play my recitation · ${seconds}s`}
  >
    {#if recorder.playing}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <rect x="7" y="5" width="3.5" height="14" rx="1"></rect>
        <rect x="13.5" y="5" width="3.5" height="14" rx="1"></rect>
      </svg>
    {:else}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5z"></path>
      </svg>
    {/if}
  </button>
{/snippet}

{#if practice.active}
  <PracticeDockFrame {practice} {learning} {label} onEnd={() => practice.end()}>
    {#if !learning}
      <ol class="flex items-center gap-1.5" aria-label="Steps">
        {#each steps as item (item)}
          {@const state = stepState(item)}
          <li
            class="flex items-center gap-1.5 text-xs {state === 'todo' ? 'text-ink-muted/60' : 'text-ink'}"
            aria-current={state === "current" ? "step" : undefined}
          >
            <span
              class="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold {state ===
              'current'
                ? 'bg-accent text-white'
                : state === 'done'
                  ? 'bg-accent-soft text-accent'
                  : 'bg-hairline text-ink-muted'}"
              aria-hidden="true"
            >
              {#if state === "done"}
                ✓
              {:else}
                <PracticeIcon step={item} class="h-3.5 w-3.5" />
              {/if}
            </span>
            {PRACTICE_STEP_LABEL[item]}
          </li>
          {#if item !== steps[steps.length - 1]}
            <span class="h-px w-4 bg-hairline" aria-hidden="true"></span>
          {/if}
        {/each}
      </ol>
    {/if}

    <p class="text-xs leading-relaxed text-ink-muted" role="status">
      {learning
        ? "Recite it from memory, aloud. When it is fluent, mark it learned."
        : stepGuidance(step)}
    </p>

    {#if learning}
      <button type="button" class={secondary} onclick={onListen} aria-label="Listen to the reciter">
        <PracticeIcon step="listen" class="mr-1.5 h-4 w-4" />
        Listen
      </button>
      {#if recorder.supported}
        <button
          type="button"
          class={secondary}
          onclick={onRecord}
          aria-label={recorder.state === "recording" ? "Stop recording" : "Record my recitation"}
        >
          <PracticeIcon step="recite" class="mr-1.5 h-4 w-4" />
          {recorder.state === "recording"
            ? "Stop"
            : recorder.hasRecording
              ? "Re-record"
              : "Record"}
        </button>
      {/if}
      {#if recorder.hasRecording}
        <button
          type="button"
          class={secondary}
          onclick={() => recorder.togglePlayback()}
          aria-label={recorder.playing ? "Pause my recitation" : "Play my recitation"}
        >
          {recorder.playing ? "Pause" : "Mine"}
        </button>
      {/if}
      <button
        type="button"
        class={primary}
        onclick={() => practice.learn()}
        aria-label="Mark as learned"
      >
        Learned
      </button>
    {:else}
      <div class="flex flex-wrap items-center gap-2">
        {#if step === "listen"}
          <button
            type="button"
            class={primary}
            onclick={onListen}
            aria-label="Listen to the reciter"
          >
            <PracticeIcon step="listen" class="mr-1.5 h-4 w-4" />
            Listen
          </button>
          <button
            type="button"
            class={secondary}
            onclick={() => practice.markListened()}
            aria-label="Skip listening"
          >
            I know it, skip listening
          </button>
        {:else if step === "recite"}
          {#if practice.listened}
            {@render back("Back to listening")}
          {/if}
          {#if recorder.supported}
            <button
              type="button"
              class={primary}
              onclick={onRecord}
              aria-label={recording ? "Stop recording" : "Record my recitation"}
              aria-pressed={recording}
            >
              <PracticeIcon
                step="recite"
                class="mr-1.5 h-4 w-4 {recording ? 'animate-pulse' : ''}"
              />
              {recording ? "Stop" : recorder.hasRecording ? "Record again" : "Record"}
            </button>
          {/if}
          <button
            type="button"
            class={recorder.supported ? secondary : primary}
            onclick={onReveal}
            aria-label="Reveal the range"
          >
            <PracticeIcon step="check" class="mr-1.5 h-4 w-4" />
            Reveal
          </button>
          {#if recorder.hasRecording}
            {@render takePlayer()}
          {/if}
        {:else}
          {@render back("Back to reciting")}
          {#if recorder.hasRecording}
            {@render takePlayer()}
          {/if}
          <button
            type="button"
            class={secondary}
            onclick={() => practice.grade("needs-work")}
            aria-label="Needs work"
            title="Start the range again tomorrow"
          >
            Needs work
          </button>
          <button
            type="button"
            class={secondary}
            onclick={() => practice.grade("good")}
            aria-label="Good"
            title="Come back a little later"
          >
            Good
          </button>
          <button
            type="button"
            class={primary}
            onclick={() => practice.grade("solid")}
            aria-label="Mark as solid"
            title="Come back much later"
          >
            Solid
          </button>
        {/if}
      </div>
    {/if}

    <footer class="flex flex-wrap items-center gap-1.5 border-t border-hairline pt-2">
      <button
        type="button"
        role="switch"
        aria-checked={practice.recite}
        aria-label="Listen first"
        class="{secondary} {practice.recite ? 'bg-accent-soft text-accent' : ''}"
        onclick={() => onRecite(!practice.recite)}
      >
        Listen first {practice.recite ? "on" : "off"}
      </button>
      <button
        type="button"
        role="switch"
        aria-checked={practice.blur}
        aria-label="Blur the rest of the page"
        class="{secondary} {practice.blur ? 'bg-accent-soft text-accent' : ''}"
        onclick={() => practice.setBlur(!practice.blur)}
      >
        Blur rest {practice.blur ? "on" : "off"}
      </button>
      <button
        type="button"
        class={secondary}
        onclick={() => practice.skip()}
        aria-label="Skip this range"
      >
        Skip range
      </button>
      {#if recorder.error}
        <span class="w-full text-[11px] text-red-700" role="alert">{recorder.error}</span>
      {/if}
    </footer>
  </PracticeDockFrame>
{:else if practice.summary}
  <!-- The day's list is done: what the sitting graded, before the panel closes. -->
  <section
    aria-label="Sitting summary"
    class="fixed inset-x-0 bottom-0 z-20 mx-2 mb-[max(0.25rem,env(safe-area-inset-bottom))] flex flex-wrap items-center gap-2 rounded-xl border border-hairline bg-surface-raised/95 px-3 py-2 shadow-lg backdrop-blur-md"
  >
    <span class="min-w-0 flex-1 text-sm font-medium">
      {summaryLine(practice.summary)}
    </span>
    <button
      type="button"
      class={primary}
      onclick={() => practice.clearSummary()}
      aria-label="Dismiss the sitting summary"
    >
      Done
    </button>
  </section>
{/if}
