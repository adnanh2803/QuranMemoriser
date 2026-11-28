/** Reader colour themes: one source of truth for the cycle and its colours. */
export const THEMES = ["parchment", "sepia", "night"] as const
export type Theme = (typeof THEMES)[number]

const COLORS: Record<Theme, string> = {
  parchment: "#fffdf7",
  sepia: "#fdf8ec",
  night: "#211e1b",
}

export const THEME_KEY = "qm.theme"

/** The next theme in the cycle, whatever is currently set. */
export function nextTheme(current: string | undefined): Theme {
  const at = current ? THEMES.indexOf(current as Theme) : -1
  return THEMES[(at + 1) % THEMES.length] ?? "parchment"
}

export function themeColor(theme: Theme): string {
  return COLORS[theme] ?? COLORS.parchment
}

/** Apply a theme to the document, including surfaces drawn above the reader. */
export function applyTheme(theme: Theme): void {
  const color = themeColor(theme)
  const root = document.documentElement.dataset
  root.theme = theme
  const element = document.documentElement
  element.style.backgroundColor = color
  element.style.colorScheme = theme === "night" ? "dark" : "light"
  document.body.style.backgroundColor = color
  localStorage.setItem(THEME_KEY, theme)

  const menu = document.getElementById("reader-menu")?.querySelector<HTMLElement>(":scope > div")
  if (menu) menu.style.backgroundColor = color
  document.querySelectorAll<HTMLElement>(".offline-audio,[role='dialog']").forEach((dialog) => {
    if (getComputedStyle(dialog).position !== "fixed") return
    const backdrop = dialog.querySelector<HTMLElement>(":scope > div[aria-hidden='true']")
    if (backdrop) backdrop.style.backgroundColor = color
    else dialog.style.backgroundColor = color
  })

  document.querySelector('meta[name="theme-color"]')?.remove()
  const meta = document.createElement("meta")
  meta.setAttribute("name", "theme-color")
  meta.setAttribute("content", color)
  document.head.appendChild(meta)
}

/** Advance the document to the next theme and return the new theme. */
export function cycleTheme(): Theme {
  const theme = nextTheme(document.documentElement.dataset.theme)
  applyTheme(theme)
  return theme
}
