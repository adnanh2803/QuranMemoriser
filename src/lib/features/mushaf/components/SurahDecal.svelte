<script lang="ts">
import type { Snippet } from "svelte"
import {
  SURAH_DECAL_PATH,
  SURAH_DECAL_VIEWBOX,
  SURAH_DECAL_WIDE_PATH,
  SURAH_DECAL_WIDE_VIEWBOX,
} from "../data/surah-decal"

interface Props {
  children: Snippet
}

let { children }: Props = $props()
</script>

<!-- The traced frame sits behind the live surah name. It is decorative only:
     the name stays real text in the calligraphic face. On phones a pre-widened
     path lengthens only the straight ruled bands; the ornaments are untouched. -->
<span class="surah-decal">
  <span class="surah-decal__frame">
    <svg
      class="surah-decal__standard"
      viewBox={SURAH_DECAL_VIEWBOX}
      preserveAspectRatio="xMidYMid meet"
      fill="currentColor"
      fill-rule="evenodd"
      aria-hidden="true"
      focusable="false"
    >
      <path d={SURAH_DECAL_PATH} />
    </svg>
    <svg
      class="surah-decal__wide"
      viewBox={SURAH_DECAL_WIDE_VIEWBOX}
      preserveAspectRatio="xMidYMid meet"
      fill="currentColor"
      fill-rule="evenodd"
      aria-hidden="true"
      focusable="false"
    >
      <path d={SURAH_DECAL_WIDE_PATH} />
    </svg>
    <span class="surah-decal__body">{@render children()}</span>
  </span>
</span>

<style>
  .surah-decal {
    position: relative;
    display: inline-flex;
    height: 100%;
    /* The traced source is 742 × 223; matching it keeps the side ornaments
       at their original proportions instead of widening them. */
    aspect-ratio: 742 / 223;
    align-items: center;
    justify-content: center;
    color: var(--mushaf-ink);
  }

  .surah-decal__frame {
    position: relative;
    display: flex;
    width: 100%;
    height: 100%;
    align-items: center;
    justify-content: center;
  }

  .surah-decal__frame svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .surah-decal__wide {
    display: none;
  }

  .surah-decal__body {
    position: relative;
    display: flex;
    width: 68%;
    height: 100%;
    align-items: center;
    justify-content: center;
  }

  @media (max-width: 640px) {
    .surah-decal {
      width: 100%;
      aspect-ratio: auto;
    }

    .surah-decal .surah-decal__standard {
      display: none;
    }

    .surah-decal .surah-decal__wide {
      display: block;
    }
  }
</style>
