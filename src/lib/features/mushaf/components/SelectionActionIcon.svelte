<!--
  One icon for a selection action. Each action has its own glyph, and the
  colour says what it does: practising is blue, bookmarks gold, learned and
  play take the accent. The colour is set by the caller through the theme
  tokens, so it reads the same on parchment, sepia and night.
-->
<script lang="ts">
export type SelectionAction =
  | "play"
  | "copy"
  | "bookmark"
  | "practise"
  | "learned"
  | "struggle"
  | "blur"

interface Props {
  action: SelectionAction
  class?: string
}

let { action, class: className = "h-4 w-4" }: Props = $props()
</script>

{#if action === "play"}
  <svg class={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M8 5.5v13a1 1 0 0 0 1.54.84l10-6.5a1 1 0 0 0 0-1.68l-10-6.5A1 1 0 0 0 8 5.5z"></path>
  </svg>
{:else}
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
    {#if action === "copy"}
      <rect x="8" y="8" width="12" height="12" rx="2"></rect>
      <path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"></path>
    {:else if action === "bookmark"}
      <path d="M6 4.75A1.75 1.75 0 0 1 7.75 3h8.5A1.75 1.75 0 0 1 18 4.75V21l-6-3.5L6 21V4.75z"></path>
    {:else if action === "practise"}
      <path d="M9.5 4.5a3 3 0 0 0-3 3v.4A3 3 0 0 0 4.5 11a3 3 0 0 0 1.5 2.6A3 3 0 0 0 6.5 19a3 3 0 0 0 3 .5V4.5z"></path>
      <path d="M14.5 4.5a3 3 0 0 1 3 3v.4A3 3 0 0 1 19.5 11a3 3 0 0 1-1.5 2.6A3 3 0 0 1 17.5 19a3 3 0 0 1-3 .5V4.5z"></path>
    {:else if action === "learned"}
      <circle cx="12" cy="12" r="8.5"></circle>
      <path d="m8.3 12.2 2.5 2.5 4.9-5.1"></path>
    {:else if action === "struggle"}
      <path d="M3.5 13.5h3.4l2-5 2.7 8.5 2.2-6.5 1.4 3H20.5"></path>
    {:else if action === "blur"}
      <circle cx="12" cy="12" r="8.5"></circle>
      <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"></path>
    {/if}
  </svg>
{/if}
