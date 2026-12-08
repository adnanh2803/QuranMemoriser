<!--
  The app's mark: the mihrab and its lamp from the Light verse, drawn inline
  rather than loaded from `public/`, so it travels inside the app bundle and a
  build always shows the mark it shipped with.

  Its three colours come from the theme's `--mark-*` tokens, so the mark takes
  the colours of the theme the reader chose. The fixed drawing for the home
  screen is `public/icons/icon.svg`.
-->
<script lang="ts">
interface Props {
  class?: string
}

let { class: className = "h-11 w-11" }: Props = $props()
</script>

<svg class={className} viewBox="0 0 512 512" role="img" aria-label="Qur’ān Memoriser">
  <rect width="512" height="512" rx="112" fill="var(--mark-tile, #0f6b4f)"></rect>
  <path
    d="M116 392V236a140 140 0 0 1 280 0v156"
    fill="none"
    stroke="var(--mark-figure, #fffdf7)"
    stroke-width="48"
    stroke-linecap="round"
  ></path>
  <circle cx="256" cy="276" r="48" fill="var(--mark-lamp, #e3bf6a)"></circle>
</svg>
