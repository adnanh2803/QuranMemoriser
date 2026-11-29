<script lang="ts">
import type { Snippet } from "svelte"
import { SURAH_DECAL_PATH, SURAH_DECAL_RULES_PATH, SURAH_DECAL_VIEWBOX } from "../data/surah-decal"

interface Props {
  children: Snippet
}

let { children }: Props = $props()
</script>

<!-- The traced frame sits behind the live surah name. It is decorative only:
     the name stays real text in the calligraphic face. On phones the ruled
     bands extend to the margins on their own, so the ornaments keep their
     proportions instead of being stretched. -->
<span class="surah-decal">
  <svg
    class="surah-decal__rules"
    viewBox={SURAH_DECAL_VIEWBOX}
    preserveAspectRatio="none"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
  >
    <path d={SURAH_DECAL_RULES_PATH} />
  </svg>
  <span class="surah-decal__frame">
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

  /* The extended rules are a phone-only treatment. */
  .surah-decal__rules {
    display: none;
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

    .surah-decal__rules {
      display: block;
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
    }

    /* The frame keeps its natural size; only the rules run to the margins. */
    .surah-decal__frame {
      width: auto;
      aspect-ratio: 3.8;
      flex: 0 0 auto;
    }
  }
</style>
