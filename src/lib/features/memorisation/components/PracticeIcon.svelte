<!--
  One small icon for the review bar: a headset for Listen, a microphone for
  Recite and an eye for Check. It keeps the stroke of the reader menu's icons
  and is decorative — the step or the button beside it names the action.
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
  {#if step === "listen"}
    <path d="M4 13.5V12a8 8 0 0 1 16 0v1.5"></path>
    <path d="M4 13.5h2.5a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H5a1 1 0 0 1-1-1z"></path>
    <path d="M20 13.5h-2.5a1.5 1.5 0 0 0-1.5 1.5v3a1.5 1.5 0 0 0 1.5 1.5H19a1 1 0 0 0 1-1z"></path>
  {:else if step === "recite"}
    <rect x="9" y="3" width="6" height="11" rx="3"></rect>
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0"></path>
    <path d="M12 17.5V21M9 21h6"></path>
  {:else}
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"></path>
    <circle cx="12" cy="12" r="3"></circle>
  {/if}
</svg>
