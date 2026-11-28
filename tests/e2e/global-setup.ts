/**
 * Playwright previews `dist/`, so a stale bundle would silently test code the
 * app no longer ships. `npm run test:e2e` builds before testing; this guard
 * also catches a bare `playwright test` or an old preview server.
 */
import { readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../..", import.meta.url))
const builtEntry = join(root, "dist", "index.html")
const watched = [
  "src",
  "index.html",
  "vite.config.ts",
  "playwright.config.ts",
  "package.json",
  "tsconfig.json",
]

function newestIn(directory: string): number {
  let newest = 0
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory() && !entry.isFile()) continue
    const path = join(directory, entry.name)
    newest = Math.max(newest, entry.isDirectory() ? newestIn(path) : statSync(path).mtimeMs)
  }
  return newest
}

export default function assertFreshBuild(): void {
  let builtAt: number
  try {
    builtAt = statSync(builtEntry).mtimeMs
  } catch {
    throw new Error("No built app found — run `npm run test:e2e` (it builds before testing)")
  }

  let sourceAt = 0
  for (const relative of watched) {
    const path = join(root, relative)
    const entry = statSync(path)
    sourceAt = Math.max(sourceAt, entry.mtimeMs, entry.isDirectory() ? newestIn(path) : 0)
  }

  if (sourceAt > builtAt) {
    throw new Error("`dist/` is older than the source — run `npm run test:e2e` to rebuild it")
  }
}
