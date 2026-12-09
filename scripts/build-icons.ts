/**
 * Writes the PNG icons a home screen and an installed app need.
 *
 * A browser tab takes the SVG (`public/icons/favicon.svg`), but a platform
 * icon is a PNG: `apple-touch-icon.png` is the image iOS puts on the home
 * screen, and `icon-192.png` and `icon-512.png` are the ones the manifest
 * hands Android, Chrome and Edge. All three are drawn from
 * `public/icons/icon.svg` — the full-bleed mark, since a platform rounds an
 * app icon itself — so the SVG stays the one drawing of the app's mark.
 *
 * Outputs (gitignored, like the Quran data; regenerate with
 * `npm run icons:build`, which `predev` and `prebuild` also run):
 *  - public/icons/apple-touch-icon.png  (180x180, iOS home screen)
 *  - public/icons/icon-192.png          (192x192, manifest)
 *  - public/icons/icon-512.png          (512x512, manifest)
 *
 * Run with:  node scripts/build-icons.ts
 */
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { drawMark, encodePng } from "./lib/mark-image.ts"

const ROOT = path.resolve(import.meta.dirname, "..")
const ICONS = path.join(ROOT, "public", "icons")
const SOURCE = path.join(ICONS, "icon.svg")

/** Each PNG the page and the manifest ask for, and the size it is drawn at. */
const TARGETS = [
  { file: "apple-touch-icon.png", size: 180 },
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
]

async function main(): Promise<void> {
  const svg = await readFile(SOURCE, "utf8")
  await mkdir(ICONS, { recursive: true })
  for (const { file, size } of TARGETS) {
    const pixels = drawMark(svg, size)
    await writeFile(path.join(ICONS, file), encodePng(pixels, size))
    console.log(`${file}: ${size}x${size}, ${(pixels.length / 1024).toFixed(1)} KB`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main()
}
