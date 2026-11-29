<script lang="ts">
import { SURAH_WORD, surahNameGlyph } from "../model/surah-names"

interface Props {
  surah: number
  /**
   * A smaller name for a line that shares its height with the basmalah.
   */
  compact?: boolean
}

let { surah, compact = false }: Props = $props()
</script>

<!-- The surah name, made a little heavier. The place-of-revelation mark sits in
     the running head so it never crowds the calligraphic name. The frame around
     it is decorative and supplied by SurahDecal, never baked into this text. -->
<span class="surah-title" class:surah-title--compact={compact}>
  <span class="ph-surah">{surahNameGlyph(surah)} {SURAH_WORD}</span>
</span>
