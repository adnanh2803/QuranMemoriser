<!--
  One review portion of the day: the ranges due, how many printed pages the
  portion may take, and how long ago each range was last checked.

  Both the recent portion (sabqi) and the older one (manzil) are the same list,
  so they share one component rather than two drifting copies.
-->
<script lang="ts">
import type { SurahSummary } from "../../../domain/schemas"
import { runVersesLabel } from "../../mushaf/model/reader-helpers"
import type { MarkGrade, MemorisationMark } from "../data/memorisation-repository"
import { daysBetween } from "../model/plan-dates"

/** A grade as the list reads it. */
const GRADE_LABEL: Record<MarkGrade, string> = {
  "needs-work": "needs work",
  good: "good",
  solid: "solid",
}

interface Props {
  /** "Recent review" or "Older review". */
  title: string
  /** How many printed pages this portion may take in a day. */
  pages: number
  marks: MemorisationMark[]
  surahs: SurahSummary[]
  today: string
  /** What the portion says when nothing in it is due. */
  empty: string
}

let { title, pages, marks, surahs, today, empty }: Props = $props()

/** "today", "yesterday", "3 days ago" for the last check of a range. */
function lastSeen(checkedOn: string | null): string {
  if (checkedOn === null) return "not checked yet"
  const days = daysBetween(checkedOn, today)
  if (days <= 0) return "checked today"
  return days === 1 ? "checked yesterday" : `checked ${days} days ago`
}
</script>

<section class="mt-3 rounded-xl border border-hairline bg-bg px-4 py-3" aria-label={title}>
  <div class="flex items-baseline justify-between gap-2">
    <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">{title}</p>
    <span class="shrink-0 text-[11px] tabular-nums text-ink-muted">
      up to {pages} {pages === 1 ? "page" : "pages"}
    </span>
  </div>
  {#if marks.length === 0}
    <p class="mt-2 text-xs leading-relaxed text-ink-muted">{empty}</p>
  {:else}
    <ul class="mt-1">
      {#each marks as mark (mark.start.surah + ":" + mark.start.ayah + "-" + mark.end.ayah)}
        <li
          class="flex items-baseline justify-between gap-2 border-b border-hairline/70 py-1.5 last:border-0"
        >
          <span class="min-w-0 truncate text-sm">{runVersesLabel(surahs, mark)}</span>
          <span class="shrink-0 text-[11px] text-ink-muted">
            {GRADE_LABEL[mark.grade]} · {lastSeen(mark.checkedOn)}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</section>
