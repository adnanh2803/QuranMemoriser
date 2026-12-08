<!--
  The app's mark: the mihrab and its lamp from the Light verse, drawn inline
  rather than loaded from `public/`, so it travels inside the app bundle and a
  build always shows the mark it shipped with.

  Its three colours are fixed, not the theme's: a brand mark that recoloured
  with the page would not be the same object as the home-screen icon, and would
  read as a piece of chrome rather than as the app. The green is the app's own
  accent, the arch is the page's ivory, and the lamp is a warm gold that keeps
  its contrast on the green in all three themes.
-->
<script lang="ts">
interface Props {
  class?: string
}

let { class: className = "h-11 w-11" }: Props = $props()

const TILE = "#0f6b4f"
const ARCH = "#fffdf7"
const LAMP = "#e8c979"
</script>

<svg class={className} viewBox="0 0 512 512" role="img" aria-label="Qur’ān Memoriser">
  <rect width="512" height="512" rx="112" fill={TILE}></rect>
  <path
    d="M116 392V236a140 140 0 0 1 280 0v156"
    fill="none"
    stroke={ARCH}
    stroke-width="48"
    stroke-linecap="round"
  ></path>
  <circle cx="256" cy="276" r="48" fill={LAMP}></circle>
</svg>
