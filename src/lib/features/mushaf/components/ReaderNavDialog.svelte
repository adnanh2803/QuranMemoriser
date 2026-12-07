<script lang="ts">
import { tick } from "svelte"
import type { AyahMeta, MushafMeta, SurahSummary } from "../../../domain/schemas"
import { type CoverageReport, coverageLabel } from "../../memorisation/model/memorisation-coverage"
import { PAGE_COUNT } from "../model/reader-page"
import { surahNameGlyph } from "../model/surah-names"
import NavItem from "./NavItem.svelte"

type NavTab = "surah" | "page" | "juz" | "hizb"

interface Props {
  open: boolean
  surahs: SurahSummary[]
  ayahs: AyahMeta[]
  meta: MushafMeta | null
  current: number
  /** Learned coverage, shown as a book icon and percentage on every row. */
  coverage: CoverageReport | null
  onClose: () => void
  onGoSurah: (surah: number) => void
  onGoJuz: (juz: number) => void
  onGoPage: (page: number) => void
  /** Open Hifz, the daily plan and its sittings. */
  onOpenHifz: () => void
}

let {
  open,
  surahs,
  ayahs,
  meta,
  current,
  coverage,
  onClose,
  onGoSurah,
  onGoJuz,
  onGoPage,
  onOpenHifz,
}: Props = $props()

let tab = $state<NavTab>("surah")
let query = $state("")
let searchInput = $state<HTMLInputElement | null>(null)
let list = $state<HTMLElement | null>(null)
let wasOpen = false

const surahNameById = $derived(new Map(surahs.map((s) => [s.surah, s.name])))
const ayahTextByKey = $derived(new Map(ayahs.map((a) => [`${a.surah}:${a.ayah}`, a.text])))

function ayahPreview(surah: number, ayah: number, max = 70): string {
  const text = ayahTextByKey.get(`${surah}:${ayah}`) ?? ""
  if (text.length <= max) return text
  return `${text.slice(0, max).trimEnd()}…`
}

const firstAyahByPage = $derived.by(() => {
  const map = new Map<number, { surah: number; ayah: number }>()
  for (const a of ayahs) {
    const prev = map.get(a.page)
    if (!prev || a.surah < prev.surah || (a.surah === prev.surah && a.ayah < prev.ayah)) {
      map.set(a.page, { surah: a.surah, ayah: a.ayah })
    }
  }
  return map
})

function surahForPage(page: number): SurahSummary | undefined {
  return surahs.find((s) => page >= s.firstPage && page <= s.lastPage)
}

function juzForPage(page: number): number {
  let juz = 1
  meta?.juzPages.forEach((start, index) => {
    if (page >= start) juz = index + 1
  })
  return juz
}

const currentSurahNumber = $derived(surahForPage(current)?.surah ?? 0)
const currentJuz = $derived(juzForPage(current))
const currentHizb = $derived(meta?.pageHizbs[current - 1] ?? 0)

function pageLabel(page: number): string {
  const first = firstAyahByPage.get(page)
  if (first) {
    const name = surahNameById.get(first.surah) ?? ""
    return `${name} ${first.surah}:${first.ayah}`
  }
  const surah = surahForPage(page)
  if (surah) return `${surah.name} ${surah.surah}:1`
  return `Page ${page}`
}

function pageRef(page: number): string {
  const first = firstAyahByPage.get(page)
  if (first) return `${first.surah}:${first.ayah}`
  const surah = surahForPage(page)
  return surah ? `${surah.surah}:1` : ""
}

const filteredSurahs = $derived.by(() => {
  const q = query.trim().toLowerCase()
  if (!q) return surahs
  return surahs.filter(
    (s) =>
      String(s.surah).includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.transliteration.toLowerCase().includes(q) ||
      s.englishName.toLowerCase().includes(q) ||
      s.arabicName.includes(query.trim()),
  )
})

const pageNumbers = $derived.by(() => {
  const q = query.trim()
  const all = Array.from({ length: PAGE_COUNT }, (_, i) => i + 1)
  return q ? all.filter((p) => String(p).includes(q)) : all
})

const juzNumbers = $derived.by(() => {
  const q = query.trim()
  const all = Array.from({ length: 30 }, (_, i) => i + 1)
  return q ? all.filter((j) => String(j).includes(q)) : all
})

const hizbNumbers = $derived.by(() => {
  const q = query.trim()
  const all = Array.from({ length: 60 }, (_, i) => i + 1)
  return q ? all.filter((h) => String(h).includes(q)) : all
})

function juzStartPage(juz: number): number {
  return meta?.juzPages[juz - 1] ?? 1
}

function hizbStartPage(hizb: number): number {
  const idx = meta?.pageHizbs.indexOf(hizb) ?? -1
  return idx >= 0 ? idx + 1 : 1
}

function selectTab(next: NavTab): void {
  tab = next
  query = ""
  void scrollToActive()
}

/** Centre the current surah/page/juz/hizb so it is visible when the list opens. */
async function scrollToActive(): Promise<void> {
  await tick()
  list?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: "center" })
}

$effect(() => {
  if (!open) {
    wasOpen = false
    return
  }
  if (wasOpen) return
  wasOpen = true
  query = ""
  // The sheet opens ready to search; switching tabs keeps the keyboard down.
  searchInput?.focus()
  void scrollToActive()
})

function goSurah(surah: number): void {
  onGoSurah(surah)
  onClose()
}

function goPage(page: number): void {
  onGoPage(page)
  onClose()
}

function goJuz(juz: number): void {
  onGoJuz(juz)
  onClose()
}

function goHizb(hizb: number): void {
  onGoPage(hizbStartPage(hizb))
  onClose()
}

function onKeydown(event: KeyboardEvent): void {
  if (!open) return
  if (event.key === "Escape") {
    event.preventDefault()
    onClose()
  }
}

const tabLabel: Record<NavTab, string> = {
  surah: "Surah",
  page: "Page",
  juz: "Juz",
  hizb: "Hizb",
}

const placeholder: Record<NavTab, string> = {
  surah: "Find surah by name or number",
  page: "Find page number",
  juz: "Find juz number",
  hizb: "Find hizb number",
}

const statusText = $derived.by(() => {
  const q = query.trim()
  if (tab === "surah") return q ? `${filteredSurahs.length} surahs` : "114 surahs"
  if (tab === "page") return q ? `${pageNumbers.length} pages` : "604 pages"
  if (tab === "juz") return q ? `${juzNumbers.length} juz` : "30 juz"
  return q ? `${hizbNumbers.length} hizb` : "60 hizb"
})
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
  <div class="fixed inset-0 z-50 bg-transparent text-ink" role="dialog" aria-modal="true" aria-label="Navigate">
    <div class="absolute inset-0 bg-page" aria-hidden="true"></div>
    <div class="relative flex h-full flex-col">
      <div class="border-b border-hairline px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-4">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="text-lg font-semibold tracking-tight">Go to</h2>
            <p class="mt-0.5 text-xs text-ink-muted">Current page {current} · {pageLabel(current)}</p>
          </div>
          <div class="flex items-center gap-1">
            <button
              class="flex items-center gap-1.5 rounded-lg border border-hairline px-2.5 py-1.5 text-sm font-medium transition hover:bg-accent-soft hover:text-accent"
              onclick={() => {
                onClose()
                onOpenHifz()
              }}
              aria-label="Open Hifz"
              title="Open Hifz"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9.5 4.5a3 3 0 0 0-3 3v.4A3 3 0 0 0 4.5 11a3 3 0 0 0 1.5 2.6A3 3 0 0 0 6.5 19a3 3 0 0 0 3 .5V4.5z"></path>
                <path d="M14.5 4.5a3 3 0 0 1 3 3v.4A3 3 0 0 1 19.5 11a3 3 0 0 1-1.5 2.6A3 3 0 0 1 17.5 19a3 3 0 0 1-3 .5V4.5z"></path>
              </svg>
              Hifz
            </button>
            <button
              class="rounded-lg p-2 text-ink-muted transition hover:bg-accent-soft hover:text-accent"
              onclick={onClose}
              aria-label="Close navigation"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </div>

        <div class="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-bg p-1" role="tablist" aria-label="Navigation category">
          {#each (["surah", "page", "juz", "hizb"] as NavTab[]) as t (t)}
            <button
              role="tab"
              aria-selected={tab === t}
              class="rounded-lg px-2 py-2 text-sm font-medium transition {tab === t ? 'bg-page text-accent shadow-sm' : 'text-ink-muted hover:text-ink'}"
              onclick={() => selectTab(t)}
            >{tabLabel[t]}</button>
          {/each}
        </div>

        <div class="mt-3">
          <input
            class="w-full rounded-xl border border-hairline bg-bg px-3 py-2.5 text-base outline-none transition focus:border-accent focus:ring-2 focus:ring-accent/20"
            type="search"
            value={query}
            oninput={(e) => (query = e.currentTarget.value)}
            placeholder={placeholder[tab]}
            aria-label={placeholder[tab]}
            bind:this={searchInput}
          />
          <div class="px-1 pt-2 text-xs text-ink-muted">{statusText}</div>
        </div>
      </div>

      <div
        class="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-3"
        bind:this={list}
      >
        {#if tab === "surah"}
          <div class="nav-list">
            {#each filteredSurahs as surah (surah.surah)}
              {@const active = surah.surah === currentSurahNumber}
              <NavItem
                index={surah.surah}
                title={surah.name}
                hero={surahNameGlyph(surah.surah)}
                revelation={surah.revelation}
                preview={ayahPreview(surah.surah, 1, 55)}
                learned={coverageLabel(coverage?.bySurah.get(surah.surah))}
                {active}
                onClick={() => goSurah(surah.surah)}
              />
            {:else}
              <div class="px-3 py-10 text-center text-sm text-ink-muted">No surahs match.</div>
            {/each}
          </div>
        {:else if tab === "page"}
          <div class="nav-list">
            {#each pageNumbers as page (page)}
              {@const first = firstAyahByPage.get(page)}
              {@const active = page === current}
              <NavItem
                index={page}
                title={`Page ${page}`}
                side={pageRef(page)}
                preview={first ? ayahPreview(first.surah, first.ayah, 55) : undefined}
                learned={coverageLabel(coverage?.byPage.get(page))}
                {active}
                onClick={() => goPage(page)}
              />
            {:else}
              <div class="px-3 py-10 text-center text-sm text-ink-muted">No pages match.</div>
            {/each}
          </div>
        {:else if tab === "juz"}
          <div class="nav-list">
            {#each juzNumbers as juz (juz)}
              {@const p = juzStartPage(juz)}
              {@const first = firstAyahByPage.get(p)}
              {@const active = juz === currentJuz}
              <NavItem
                index={juz}
                title={`Juz ${juz}`}
                side={String(p)}
                preview={first ? ayahPreview(first.surah, first.ayah, 55) : undefined}
                learned={coverageLabel(coverage?.byJuz.get(juz))}
                {active}
                onClick={() => goJuz(juz)}
              />
            {:else}
              <div class="px-3 py-10 text-center text-sm text-ink-muted">No juz match.</div>
            {/each}
          </div>
        {:else}
          <div class="nav-list">
            {#each hizbNumbers as hizb (hizb)}
              {@const p = hizbStartPage(hizb)}
              {@const first = firstAyahByPage.get(p)}
              {@const active = hizb === currentHizb}
              <NavItem
                index={hizb}
                title={`Hizb ${hizb}`}
                side={String(p)}
                preview={first ? ayahPreview(first.surah, first.ayah, 55) : undefined}
                learned={coverageLabel(coverage?.byHizb.get(hizb))}
                {active}
                onClick={() => goHizb(hizb)}
              />
            {:else}
              <div class="px-3 py-10 text-center text-sm text-ink-muted">No hizb match.</div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .nav-list {
    display: flex;
    flex-direction: column;
    padding: 2px 0;
  }
</style>
