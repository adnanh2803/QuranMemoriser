<script lang="ts">
import type { Snippet } from "svelte"
import { SURAH_DECAL_PATH, SURAH_DECAL_VIEWBOX } from "../data/surah-decal"

interface Props {
  children: Snippet
}

let { children }: Props = $props()
</script>

<!-- The traced frame sits behind the live surah name. It is decorative only:
     the name stays real text in the calligraphic face. -->
<span class="surah-decal">
  <svg
    viewBox={SURAH_DECAL_VIEWBOX}
    preserveAspectRatio="none"
    fill="currentColor"
    fill-rule="evenodd"
    aria-hidden="true"
    focusable="false"
  >
    <path d={SURAH_DECAL_PATH} />
  </svg>
  <span class="surah-decal__body">{@render children()}</span>
</span>

<style>
  .surah-decal {
    position: relative;
    display: inline-flex;
    height: 100%;
    aspect-ratio: 3.8;
    align-items: center;
    justify-content: center;
    color: var(--mushaf-ink);
  }

  .surah-decal svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .surah-decal__body {
    position: relative;
    display: flex;
    width: 68%;
    height: 100%;
    align-items: center;
    justify-content: center;
  }

  /* On phones the frame spans the full measure, from margin to margin. */
  @media (max-width: 640px) {
    .surah-decal {
      width: 100%;
      aspect-ratio: auto;
    }
  }
</style>
