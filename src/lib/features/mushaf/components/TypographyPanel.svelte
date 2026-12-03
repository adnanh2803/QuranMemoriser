<!--
  Reader typography: line spacing, word spacing and alignment for the sheet.
  The page keeps its 15-line grid, so a larger line ratio trades against the
  type size; the panel says so rather than hiding the effect.
-->
<script lang="ts">
import {
  LINE_RATIO_STEP,
  MAX_LINE_RATIO,
  MAX_WORD_GAP_EM,
  MIN_LINE_RATIO,
  type SheetTypography,
  WORD_GAP_STEP,
} from "../model/typography"

interface Props {
  typography: SheetTypography
  onChange: (value: SheetTypography) => void
  onReset: () => void
}

let { typography, onChange, onReset }: Props = $props()

const ratios: number[] = []
for (let ratio = MIN_LINE_RATIO; ratio <= MAX_LINE_RATIO + 0.001; ratio += LINE_RATIO_STEP) {
  ratios.push(Number(ratio.toFixed(2)))
}
const gaps: number[] = []
for (let gap = 0; gap <= MAX_WORD_GAP_EM + 0.001; gap += WORD_GAP_STEP) {
  gaps.push(Number(gap.toFixed(2)))
}

const chip = "rounded-full border px-3 py-1.5 text-xs font-medium transition"
const on = "border-accent bg-accent-soft text-accent"
const off = "border-hairline text-ink-muted hover:bg-accent-soft hover:text-ink"

function setLineRatio(lineRatio: number | null): void {
  onChange({ ...typography, lineRatio })
}

function setWordGap(wordGapEm: number): void {
  onChange({ ...typography, wordGapEm })
}

function setAlign(align: SheetTypography["align"]): void {
  onChange({ ...typography, align })
}
</script>

<section
  class="rounded-2xl border border-hairline bg-bg px-3 py-3 shadow-sm"
  aria-label="Page typography"
>
  <div class="flex items-center justify-between gap-2">
    <h2 class="text-sm font-medium">Page typography</h2>
    <button
      type="button"
      class="rounded-full px-2.5 py-1 text-xs text-ink-muted transition hover:bg-accent-soft hover:text-ink"
      onclick={onReset}>Reset</button
    >
  </div>

  <div class="mt-3">
    <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">Line spacing</p>
    <div class="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Line spacing">
      <button
        type="button"
        class="{chip} {typography.lineRatio === null ? on : off}"
        aria-pressed={typography.lineRatio === null}
        onclick={() => setLineRatio(null)}>Auto</button
      >
      {#each ratios as ratio (ratio)}
        <button
          type="button"
          class="{chip} {typography.lineRatio === ratio ? on : off}"
          aria-pressed={typography.lineRatio === ratio}
          onclick={() => setLineRatio(ratio)}>{ratio.toFixed(2)}</button
        >
      {/each}
    </div>
  </div>

  <div class="mt-3">
    <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">
      Word spacing (em)
    </p>
    <div class="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Word spacing">
      {#each gaps as gap (gap)}
        <button
          type="button"
          class="{chip} {typography.wordGapEm === gap ? on : off}"
          aria-pressed={typography.wordGapEm === gap}
          onclick={() => setWordGap(gap)}>{gap.toFixed(1)}</button
        >
      {/each}
    </div>
  </div>

  <div class="mt-3">
    <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">Alignment</p>
    <div class="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Alignment">
      <button
        type="button"
        class="{chip} {typography.align === 'justify' ? on : off}"
        aria-pressed={typography.align === "justify"}
        onclick={() => setAlign("justify")}>Justify</button
      >
      <button
        type="button"
        class="{chip} {typography.align === 'center' ? on : off}"
        aria-pressed={typography.align === "center"}
        onclick={() => setAlign("center")}>Centre</button
      >
    </div>
  </div>

  <p class="mt-3 text-[11px] leading-relaxed text-ink-muted">
    The page keeps its printed 15-line grid, so a wider line ratio trades against the type size.
  </p>

  <details class="mt-3 overflow-hidden rounded-xl border border-hairline bg-surface">
    <summary class="cursor-pointer px-3 py-2.5 text-sm font-medium text-ink transition hover:bg-accent-soft">
      Selection preview
    </summary>
    <div class="px-2 pb-2">
      <img
        src="{import.meta.env.BASE_URL}selection-ink-preview.svg"
        alt="Illustration of a selected Quran word shown in accent-colored ink without a background or outline."
        class="block h-auto w-full rounded-lg"
        loading="lazy"
        decoding="async"
      />
    </div>
  </details>
</section>
