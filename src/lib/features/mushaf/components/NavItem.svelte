<script lang="ts">
import RevelationMark from "./RevelationMark.svelte"

interface Props {
  /** Surah number, page number, juz, or hizb shown on the leading edge. */
  index: string | number
  /** Primary title: surah name, "Page N", "Juz N", or "Hizb N". */
  title: string
  /** Revelation place for surah rows (makkah | madinah). */
  revelation?: "makkah" | "madinah"
  /** Arabic side label: surah Arabic name or page reference. */
  side?: string
  /** Secondary preview line, typically the first ayah in Arabic. */
  preview?: string
  /** Whether this item is the currently active location. */
  active?: boolean
  onClick: () => void
}

let { index, title, revelation, side, preview, active = false, onClick }: Props = $props()
</script>

<button
  class="nav-item"
  class:active
  aria-current={active ? "true" : undefined}
  onclick={onClick}
>
  <span class="nav-item__index">{index}</span>

  <div class="nav-item__body">
    <div class="nav-item__title-row">
      <span class="nav-item__title">{title}</span>
      {#if revelation}
        <RevelationMark
          revelation={revelation}
          label={revelation === "makkah" ? "Makkah" : "Madinah"}
          class="h-4 w-4 shrink-0 text-ink-muted"
        />
      {/if}
    </div>
    {#if preview}
      <span class="nav-item__preview ar" dir="rtl">{preview}</span>
    {/if}
  </div>

  {#if side}
    <span class="nav-item__side ar" dir="rtl">{side}</span>
  {/if}
</button>

<style>
  .nav-item {
    width: 100%;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 11px 10px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    cursor: pointer;
    transition: background-color 140ms ease;
  }

  .nav-item:not(:last-child) {
    box-shadow: inset 0 -1px 0 color-mix(in srgb, var(--color-hairline) 75%, transparent);
  }

  .nav-item:hover {
    background: var(--color-accent-soft);
  }

  .nav-item.active {
    background: color-mix(in srgb, var(--color-accent-soft) 65%, transparent);
  }

  /* Leading number: plain, no background, no border. */
  .nav-item__index {
    flex-shrink: 0;
    color: var(--color-ink-muted);
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    text-align: center;
    padding-top: 2px;
  }

  .nav-item.active .nav-item__index {
    color: var(--color-accent);
    font-weight: 600;
  }

  .nav-item__body {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 4px;
  }

  .nav-item__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .nav-item__title {
    min-width: 0;
    overflow: hidden;
    color: var(--color-ink);
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.01em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Preview line: Arabic calligraphy needs room for ascenders and descenders.
     max-height clips from the bottom only — the top of the first line is never cut. */
  .nav-item__preview {
    min-width: 0;
    overflow: hidden;
    color: color-mix(in srgb, var(--color-ink-muted) 85%, transparent);
    font-size: 13px;
    line-height: 1.6;
    max-height: 3.2em; /* two lines at 1.6 line-height */
    white-space: normal;
  }

  .ar {
    min-width: 0;
    font-family: "Amiri", "Noto Naskh Arabic", "Scheherazade New", "Traditional Arabic", serif;
    line-height: 1.7;
    /* Arabic glyphs have tall ascenders and descenders — never clip vertically here. */
  }

  .nav-item__side {
    flex-shrink: 0;
    max-width: 40%;
    color: var(--color-ink);
    font-size: 19px;
    line-height: 1.3;
    text-align: right;
    /* Arabic name is short; keep it on one line but don't clip its height. */
    overflow: visible;
    white-space: nowrap;
  }

  @media (min-width: 640px) {
    .nav-item {
      padding: 13px 12px;
    }

    .nav-item__title {
      font-size: 16px;
    }

    .nav-item__preview {
      font-size: 14px;
    }

    .nav-item__side {
      font-size: 21px;
    }
  }
</style>
