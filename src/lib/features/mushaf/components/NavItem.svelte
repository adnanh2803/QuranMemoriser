<script lang="ts">
import RevelationMark from "./RevelationMark.svelte"

interface Props {
  /** Surah number, page number, juz, or hizb shown on the leading edge. */
  index: string | number
  /** Primary title: surah name, "Page N", "Juz N", or "Hizb N". */
  title: string
  /** Ornamental surah-name glyph. Present only on surah rows; switches to the Arabic-first hero layout. */
  hero?: string
  /** Revelation place for surah rows (makkah | madinah). */
  revelation?: "makkah" | "madinah"
  /** Arabic side label for non-surah rows: a page or verse reference. */
  side?: string
  /** Secondary preview line, typically the first ayah in Arabic. */
  preview?: string
  /** Whole-percent learned, drawn as plain trailing text when it is above zero. */
  percent?: number
  /** Whether this item is the currently active location. */
  active?: boolean
  onClick: () => void
}

let {
  index,
  title,
  hero,
  revelation,
  side,
  preview,
  percent,
  active = false,
  onClick,
}: Props = $props()
</script>

<button
  class="nav-item"
  class:hero={Boolean(hero)}
  class:active
  aria-current={active ? "true" : undefined}
  onclick={onClick}
>
  <div class="nav-item__body">
    <div class="nav-item__title-row">
      {#if hero}
        <span class="nav-item__hero" aria-hidden="true">{hero}</span>
        {#if revelation}
          <RevelationMark
            revelation={revelation}
            label={revelation === "makkah" ? "Makkah" : "Madinah"}
            class="h-4 w-4 shrink-0 text-ink-muted"
          />
        {/if}
        <span class="nav-item__title">{title}</span>
        <span class="nav-item__index">{index}</span>
      {:else}
        <span class="nav-item__index">{index}</span>
        <span class="nav-item__title">{title}</span>
        {#if revelation}
          <RevelationMark
            revelation={revelation}
            label={revelation === "makkah" ? "Makkah" : "Madinah"}
            class="h-4 w-4 shrink-0 text-ink-muted"
          />
        {/if}
      {/if}
      {#if percent !== undefined && percent > 0}
        <span
          class="nav-item__percent"
          data-memorisation-percent={percent}
          title="{percent}% of the words learned"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"></path>
            <path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"></path>
          </svg>
          {percent}%
        </span>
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
    padding: 12px 10px;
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
    background: color-mix(in srgb, var(--color-accent-soft) 80%, transparent);
  }

  /* The number stays plain in every state; the row background and the names
     carry the active state instead. */
  .nav-item__index {
    flex-shrink: 0;
    min-width: 24px;
    color: var(--color-ink-muted);
    font-size: 13px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  .nav-item__body {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
    gap: 5px;
  }

  .nav-item__title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  /* The surah row reads right-to-left: calligraphic name, revelation mark,
     then the transliteration pushed to the far leading edge. */
  .nav-item.hero {
    gap: 12px;
    padding: 13px 12px 12px;
  }

  .nav-item.hero .nav-item__title-row {
    direction: rtl;
    justify-content: flex-end;
    gap: 8px;
  }

  .nav-item__hero {
    flex-shrink: 0;
    color: var(--color-ink);
    font-family: "SuraNames", "Amiri", serif;
    font-size: 34px;
    line-height: 1.2;
    direction: rtl;
    unicode-bidi: isolate;
  }

  .nav-item.active .nav-item__hero {
    color: var(--color-accent);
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

  .nav-item.hero .nav-item__title {
    /* No auto margin: the name, revelation mark, and transliteration stay a
       tight inline group instead of being pulled apart across the row. */
    direction: ltr;
    color: var(--color-ink-muted);
    font-size: 13px;
    font-weight: 500;
    text-align: left;
  }

  .nav-item.active .nav-item__title {
    color: var(--color-accent);
  }

  /* Learned coverage for the rows that have any: the book icon and the plain
     tabular percentage, quiet enough that an untouched list stays as it was. */
  .nav-item__percent {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 4px;
    color: var(--color-ink-muted);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  /* Preview: Arabic needs room for ascenders and descenders. max-height clips
     from the bottom only, so the top of the first line is never cut. */
  .nav-item__preview {
    min-width: 0;
    overflow: hidden;
    color: color-mix(in srgb, var(--color-ink-muted) 90%, transparent);
    font-size: 14px;
    line-height: 1.7;
    max-height: 3.4em;
    white-space: normal;
  }

  /* On surah rows the preview sits at the right edge, under the Arabic name. */
  .nav-item.hero .nav-item__preview {
    align-self: flex-end;
    max-width: 100%;
    text-align: right;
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
      padding: 14px 12px;
    }

    .nav-item.hero {
      padding: 17px 14px 16px;
    }

    .nav-item__hero {
      font-size: 40px;
    }

    .nav-item:not(.hero) .nav-item__title {
      font-size: 16px;
    }

    .nav-item__side {
      font-size: 21px;
    }
  }
</style>
