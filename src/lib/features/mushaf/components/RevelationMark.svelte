<script lang="ts">
import { faKaaba } from "@fortawesome/free-solid-svg-icons/faKaaba"
import { faMosque } from "@fortawesome/free-solid-svg-icons/faMosque"
import { FontAwesomeIcon } from "@fortawesome/svelte-fontawesome"

interface Props {
  revelation?: "makkah" | "madinah"
  /** Accessible description when the mark stands on its own. */
  label?: string
}

let { revelation, label }: Props = $props()
</script>

{#if revelation}
  <span
    class="revelation-mark"
    role={label ? "img" : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : "true"}
    data-revelation={revelation}
  >
    {#if revelation === "madinah"}
      <FontAwesomeIcon icon={faMosque} />
    {:else}
      <FontAwesomeIcon icon={faKaaba} />
    {/if}
  </span>
{/if}
