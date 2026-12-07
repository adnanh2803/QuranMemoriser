<!--
  One small icon for a step of the review bar: an eye for looking at the range,
  a microphone for reciting it, a record dot for capturing it and a tick for
  comparing it. It keeps the stroke of the reader menu's icons and is decorative —
  the step or the button beside it names the action.
-->
<script lang="ts">
import type { PracticeStep } from "../model/practice-steps"

interface Props {
  step: PracticeStep
  class?: string
}

let { step, class: className = "h-4 w-4" }: Props = $props()
</script>

<svg
  class={className}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  {#if step === "blur"}
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"></path>
    <circle cx="12" cy="12" r="3"></circle>
  {:else if step === "repeat"}
    <rect x="9" y="3" width="6" height="11" rx="3"></rect>
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0"></path>
    <path d="M12 17.5V21M9 21h6"></path>
  {:else if step === "record"}
    <circle cx="12" cy="12" r="7"></circle>
    <circle cx="12" cy="12" r="3" fill="var(--danger)" stroke="none"></circle>
  {:else}
    <path d="m5 12.5 4.5 4.5L19 7.5"></path>
  {/if}
</svg>
