<script lang="ts">
import { SURAH_WORD, surahNameGlyph } from "../model/surah-names"

interface Props {
  surah: number
}

let { surah }: Props = $props()
</script>

<!-- The surah name, made a little heavier. The place-of-revelation mark sits in
     the navigation list so it never crowds the calligraphic name. The frame around
     it is decorative and supplied by SurahDecal, never baked into this text. -->
<span class="surah-title">
  <span class="ph-surah">{surahNameGlyph(surah)} {SURAH_WORD}</span>
</span>
