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
    display: grid;
    grid-template-columns: 2.25rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 10px;
    padding: 10px 8px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    text-align: left;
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

  .nav-item__index {
    color: var(--color-ink-muted);
    font-size: 12px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    text-align: end;
    padding-inline-end: 2px;
  }

  .nav-item.active .nav-item__index {
    color: var(--color-accent);
    font-weight: 600;
  }

  .nav-item__body {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 3px;
  }

  .nav-item__title-row {
    display: flex;
    align-items: center;
    gap: 7px;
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

  .nav-item__preview {
    min-width: 0;
    overflow: hidden;
    color: color-mix(in srgb, var(--color-ink-muted) 85%, transparent);
    font-size: 13px;
    line-height: 1.5;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .ar {
    min-width: 0;
    font-family: "Amiri", "Noto Naskh Arabic", "Scheherazade New", "Traditional Arabic", serif;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .nav-item__side {
    flex-shrink: 0;
    max-width: 42%;
    color: var(--color-ink);
    font-size: 19px;
    line-height: 1.2;
    text-align: right;
  }

  @media (min-width: 640px) {
    .nav-item {
      padding: 12px 10px;
    }

    .nav-item__title {
      font-size: 16px;
    }

    .nav-item__side {
      font-size: 21px;
    }
  }
</style>
