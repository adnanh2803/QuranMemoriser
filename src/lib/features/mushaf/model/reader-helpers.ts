import type { SurahSummary, VerseKey } from "../../../domain/schemas"
import type { DailyPlan } from "../../memorisation/model/day-plan"
import type { SelectionRun } from "./selection.svelte"

export function wordRangeLabel(range: SelectionRun): string {
  const start = `${range.start.surah}:${range.start.ayah} word ${range.start.word}`
  const end = `${range.end.surah}:${range.end.ayah} word ${range.end.word}`
  return `${start}–${end}`
}

export function surahNameOf(surahs: readonly SurahSummary[], surah: number): string {
  return surahs.find((item) => item.surah === surah)?.name ?? `Surah ${surah}`
}

export function verseSurah(surahs: readonly SurahSummary[], key: VerseKey): string {
  const surah = Number.parseInt(key, 10)
  return Number.isNaN(surah) ? key : surahNameOf(surahs, surah)
}

export function wordRangeTitle(range: SelectionRun): string {
  const start = `${range.start.surah}:${range.start.ayah}`
  const end = `${range.end.surah}:${range.end.ayah}`
  const span = start === end ? start : `${start}–${end}`
  return `${span} · words ${range.start.word}–${range.end.word}`
}

export function wordRangeSurahs(surahs: readonly SurahSummary[], range: SelectionRun): string {
  const first = surahNameOf(surahs, range.start.surah)
  return range.start.surah === range.end.surah
    ? first
    : `${first} – ${surahNameOf(surahs, range.end.surah)}`
}

export function surahOfPage(surahs: readonly SurahSummary[], page: number): SurahSummary | null {
  return surahs.find((item) => page >= item.firstPage && page <= item.lastPage) ?? null
}

/** How many ayat a printed run touches, across surahs when it crosses one. */
export function runVerseCount(surahs: readonly SurahSummary[], run: SelectionRun): number {
  let count = 0
  for (const summary of surahs) {
    if (summary.surah < run.start.surah || summary.surah > run.end.surah) continue
    const from = summary.surah === run.start.surah ? run.start.ayah : 1
    const to = summary.surah === run.end.surah ? run.end.ayah : summary.verseCount
    if (to >= from) count += to - from + 1
  }
  return count
}

/** "Al-Fatihah 1:7", or "Al-Baqarah 2:1–2:5", for a run in one or two surahs. */
export function runVersesLabel(surahs: readonly SurahSummary[], run: SelectionRun): string {
  const startName = surahNameOf(surahs, run.start.surah)
  const start = `${run.start.surah}:${run.start.ayah}`
  if (run.start.surah === run.end.surah) {
    return run.start.ayah === run.end.ayah
      ? `${startName} ${start}`
      : `${startName} ${start}–${run.end.ayah}`
  }
  return `${startName} ${start} – ${surahNameOf(surahs, run.end.surah)} ${run.end.surah}:${run.end.ayah}`
}

/** One line for the menu: the streak, what is due, and what comes next. */
export function planSummaryText(
  plan: DailyPlan,
  streak: number,
  surahs: readonly SurahSummary[],
): string {
  const parts: string[] = []
  const due = plan.sabqi.length + plan.manzil.length
  if (streak > 1) parts.push(`${streak}-day streak`)
  if (due > 0) parts.push(`${due} to review`)
  if (plan.sabaq !== null) parts.push(`${runVersesLabel(surahs, plan.sabaq)} next`)
  return parts.length === 0 ? "Set the surah you are memorising" : parts.join(" · ")
}
