<!--
  Today's plan: the surah being memorised and its next new ayat, the learned
  ranges that want review today split into the recent and the older ones, the
  streak, and what the last two weeks looked like.

  The panel only shows what the stores and the word index already say; every
  action is a callback to the reader.
-->
<script lang="ts">
import type { SelectionRun, SurahSummary } from "../../../domain/schemas"
import { runVersesLabel } from "../../mushaf/model/reader-helpers"
import type { PlanDay, PlanSettings } from "../data/plan-repository"
import type { Struggle } from "../data/struggle-repository"
import type { DailyPlan } from "../model/day-plan"
import { shiftDay } from "../model/plan-dates"
import PlanReview from "./PlanReview.svelte"
import PlanStruggles from "./PlanStruggles.svelte"

interface Props {
  open: boolean
  plan: DailyPlan
  settings: PlanSettings
  /** Consecutive active days. */
  streak: number
  /** The newest logged days, oldest first. */
  recentDays: PlanDay[]
  today: string
  surahs: SurahSummary[]
  /** The spots the reader stumbles on, and what the panel may do with them. */
  struggles: Struggle[]
  onClose: () => void
  onStartReview: () => void
  onOpenPortion: () => void
  onLearnPortion: () => void
  onChooseSurah: (surah: number) => void
  onSetDailyAyat: (ayat: number) => void
  onSetRepeats: (repeats: number) => void
  onSetSabqiPages: (pages: number) => void
  onSetManzilPages: (pages: number) => void
  onCheckStruggles: () => void
  onShowStruggle: (run: SelectionRun) => void
  onForgetStruggle: (run: SelectionRun) => void
}

let {
  open,
  plan,
  settings,
  streak,
  recentDays,
  today,
  surahs,
  struggles,
  onClose,
  onStartReview,
  onOpenPortion,
  onLearnPortion,
  onChooseSurah,
  onSetDailyAyat,
  onSetRepeats,
  onSetSabqiPages,
  onSetManzilPages,
  onCheckStruggles,
  onShowStruggle,
  onForgetStruggle,
}: Props = $props()

const surah = $derived(settings.surah === null ? null : (surahs[settings.surah - 1] ?? null))
const portionLabel = $derived(plan.sabaq ? runVersesLabel(surahs, plan.sabaq) : "")
const dueCount = $derived(plan.sabqi.length + plan.manzil.length)
const activeDays = $derived(
  new Set(recentDays.filter((day) => day.learned + day.reviewed > 0).map((day) => day.date)),
)
/** The last two weeks, oldest first, for the strip. */
const strip = $derived.by(() =>
  Array.from({ length: 14 }, (_, index) => shiftDay(today, index - 13)),
)
const progress = $derived(
  plan.surahVerseCount > 0 ? Math.round((plan.surahLearned / plan.surahVerseCount) * 100) : 0,
)

/** The days the whole memorised set takes at this budget, said back plainly. */
const cycleLine = $derived(
  `Every page you know comes back within ${plan.pages.cycle} ${plan.pages.cycle === 1 ? "day" : "days"}.`,
)

function onKeydown(event: KeyboardEvent): void {
  if (!open) return
  if (event.key === "Escape") {
    event.preventDefault()
    onClose()
  }
}
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
  <div
    class="fixed inset-0 z-50 bg-transparent text-ink"
    role="dialog"
    aria-modal="true"
    aria-label="Hifz"
  >
    <div class="absolute inset-0 bg-page" aria-hidden="true"></div>
    <div class="relative flex h-full flex-col">
      <header class="border-b border-hairline px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold tracking-tight">Hifz</h2>
            <p class="mt-0.5 text-xs text-ink-muted">
              {streak} {streak === 1 ? "day" : "days"} in a row · {plan.learnedToday}/{settings.dailyAyat}
              ayat learned · {plan.reviewedToday} reviewed
            </p>
          </div>
          <button
            class="rounded-lg p-2 text-ink-muted transition hover:bg-accent-soft hover:text-accent"
            onclick={onClose}
            aria-label="Close Hifz"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div class="mt-3 flex items-end gap-1" aria-hidden="true">
          {#each strip as date (date)}
            <span
              class="h-6 flex-1 rounded-sm {activeDays.has(date) ? 'bg-accent' : 'bg-hairline'}"
            ></span>
          {/each}
        </div>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-3">
        <section class="mt-3 rounded-xl border border-hairline bg-bg px-4 py-3" aria-label="New portion">
          <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">New today</p>
          {#if surah === null}
            <p class="mt-1.5 text-xs leading-relaxed text-ink-muted">
              Choose the surah you are memorising and the plan will propose its next ayat each day.
            </p>
            <select
              class="mt-2 w-full rounded-lg border border-hairline bg-surface px-2 py-1.5 text-sm"
              aria-label="Surah to memorise"
              value={0}
              onchange={(event) => onChooseSurah(Number(event.currentTarget.value))}
            >
              <option value={0} disabled>Choose a surah…</option>
              {#each surahs as item (item.surah)}
                <option value={item.surah}>{item.surah}. {item.name}</option>
              {/each}
            </select>
          {:else}
            <div class="mt-1.5 flex items-baseline justify-between gap-2">
              <span class="min-w-0 truncate text-sm font-medium">{surah.name}</span>
              <span class="shrink-0 text-xs tabular-nums text-ink-muted">
                {plan.surahLearned}/{plan.surahVerseCount} ayat · {progress}%
              </span>
            </div>
            <span class="mt-1.5 block h-1 overflow-hidden rounded-full bg-hairline">
              <span class="block h-full rounded-full bg-accent" style={`width: ${progress}%`}></span>
            </span>

            {#if plan.sabaq}
              <div class="mt-3 flex flex-wrap items-center gap-2">
                <span class="min-w-0 flex-1 truncate text-sm text-ink-muted" data-portion-label>
                  {portionLabel}
                </span>
                <button
                  type="button"
                  class="rounded-lg border border-hairline px-2.5 py-1.5 text-xs font-medium transition hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  onclick={onOpenPortion}
                  aria-label="Go to the new portion"
                >
                  Go to it
                </button>
                <button
                  type="button"
                  class="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  onclick={onLearnPortion}
                  aria-label="Mark the new portion as learned"
                >
                  Learned
                </button>
              </div>
            {:else if plan.surahDone}
              <p class="mt-2 text-xs leading-relaxed text-ink-muted">
                Every verse of {surah.name} is learned. Choose the next surah when you are ready.
              </p>
              <select
                class="mt-2 w-full rounded-lg border border-hairline bg-surface px-2 py-1.5 text-sm"
                aria-label="Surah to memorise"
                value={settings.surah ?? 0}
                onchange={(event) => onChooseSurah(Number(event.currentTarget.value))}
              >
                {#each surahs as item (item.surah)}
                  <option value={item.surah}>{item.surah}. {item.name}</option>
                {/each}
              </select>
            {:else}
              <p class="mt-2 text-xs leading-relaxed text-ink-muted">
                Today’s ayat are done. Come back tomorrow for the next ones.
              </p>
            {/if}
          {/if}
        </section>

        <div class="mt-3 flex items-center justify-between gap-2" aria-label="Due for review">
          <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">
            Due for review
          </p>
          {#if dueCount > 0}
            <button
              type="button"
              class="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              onclick={onStartReview}
              aria-label="Start review"
            >
              Start review ({dueCount})
            </button>
          {/if}
        </div>

        <PlanReview
          title="Recent review"
          pages={plan.pages.sabqi}
          marks={plan.sabqi}
          {surahs}
          {today}
          empty="Nothing recent is due today."
        />
        <PlanReview
          title="Older review"
          pages={plan.pages.manzil}
          marks={plan.manzil}
          {surahs}
          {today}
          empty="Nothing older is due today."
        />

        {#if plan.waiting > 0}
          <p class="mt-2 text-xs leading-relaxed text-ink-muted" data-waiting>
            {plan.waiting} more {plan.waiting === 1 ? "range waits" : "ranges wait"} for tomorrow, so
            the day stays within its page budget.
          </p>
        {:else if dueCount === 0}
          <p class="mt-2 text-xs leading-relaxed text-ink-muted">
            Nothing due today. Learned ranges come back the day after they are learned, then later as
            each check is graded well.
          </p>
        {/if}
        <p class="mt-2 text-[11px] leading-relaxed text-ink-muted">{cycleLine}</p>

        <PlanStruggles
          {struggles}
          {surahs}
          {today}
          onCheck={onCheckStruggles}
          onShow={onShowStruggle}
          onForget={onForgetStruggle}
        />

        <section class="mt-3 rounded-xl border border-hairline bg-bg px-4 py-3" aria-label="Plan settings">
          <p class="text-[10px] font-semibold tracking-[0.14em] text-ink-muted uppercase">Daily target</p>
          <div class="mt-2 flex flex-wrap items-center gap-2">
            <label class="flex items-center gap-2 text-sm">
              <span class="text-ink-muted">Ayat a day</span>
              <select
                class="rounded-lg border border-hairline bg-surface px-2 py-1 text-sm tabular-nums"
                aria-label="Ayat a day"
                value={settings.dailyAyat}
                onchange={(event) => onSetDailyAyat(Number(event.currentTarget.value))}
              >
                {#each [1, 2, 3, 4, 5, 7, 10] as ayat (ayat)}
                  <option value={ayat}>{ayat}</option>
                {/each}
              </select>
            </label>
            <label class="flex items-center gap-2 text-sm">
              <span class="text-ink-muted">Repeats</span>
              <select
                class="rounded-lg border border-hairline bg-surface px-2 py-1 text-sm tabular-nums"
                aria-label="Repeats a sitting"
                value={settings.repeats}
                onchange={(event) => onSetRepeats(Number(event.currentTarget.value))}
              >
                {#each [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as count (count)}
                  <option value={count}>{count}</option>
                {/each}
              </select>
            </label>
            <label class="flex items-center gap-2 text-sm">
              <span class="text-ink-muted">Recent pages</span>
              <select
                class="rounded-lg border border-hairline bg-surface px-2 py-1 text-sm tabular-nums"
                aria-label="Recent pages a day"
                value={settings.sabqiPages}
                onchange={(event) => onSetSabqiPages(Number(event.currentTarget.value))}
              >
                {#each [5, 10, 15, 20, 30, 40, 60] as pages (pages)}
                  <option value={pages}>{pages}</option>
                {/each}
              </select>
            </label>
            <label class="flex items-center gap-2 text-sm">
              <span class="text-ink-muted">Older pages</span>
              <select
                class="rounded-lg border border-hairline bg-surface px-2 py-1 text-sm tabular-nums"
                aria-label="Older pages a day"
                value={settings.manzilPages}
                onchange={(event) => onSetManzilPages(Number(event.currentTarget.value))}
              >
                {#each [5, 10, 20, 30, 40, 60, 100] as pages (pages)}
                  <option value={pages}>{pages}</option>
                {/each}
              </select>
            </label>
            <label class="flex w-full items-center gap-2 text-sm">
              <span class="shrink-0 text-ink-muted">Surah</span>
              <select
                class="min-w-0 flex-1 rounded-lg border border-hairline bg-surface px-2 py-1 text-sm"
                aria-label="Surah to memorise"
                value={settings.surah ?? 0}
                onchange={(event) => onChooseSurah(Number(event.currentTarget.value))}
              >
                <option value={0} disabled>Choose…</option>
                {#each surahs as item (item.surah)}
                  <option value={item.surah}>{item.surah}. {item.name}</option>
                {/each}
              </select>
            </label>
          </div>
        </section>
      </div>
    </div>
  </div>
{/if}
