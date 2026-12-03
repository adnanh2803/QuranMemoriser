// Temporary: paint every glyph of the page fonts in real WebKit and Chromium and
// report the ones that come out blank. Run by .github/workflows/webkit-probe.yml.
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { chromium, webkit } from "playwright-core"

const BASE = "https://quranmemoriser.adnanhodzic9090.workers.dev"
const BLANK = 3
const VARIANTS = "/tmp/variants"
const FOCUS = 0xfb7d

const getJson = async (url) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`)
  return response.json()
}
const getBytes = async (url) => {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`)
  return Buffer.from(await response.arrayBuffer())
}

const charsOf = (chunk) => {
  const set = new Set()
  for (const line of chunk.lines) {
    if (line.kind !== "words") continue
    for (const word of line.words) for (const ch of word.g) if (ch !== " ") set.add(ch)
  }
  return [...set]
}

let counter = 0
const probe = async (page, bytes, chars) => {
  const family = `probe-${++counter}`
  return page.evaluate(
    async ({ b64, family, chars }) => {
      try {
        const bin = atob(b64)
        const raw = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i)
        const face = new FontFace(family, raw.buffer)
        await face.load()
        document.fonts.add(face)
        const canvas = document.createElement("canvas")
        canvas.width = 420
        canvas.height = 170
        const ctx = canvas.getContext("2d", { willReadFrequently: true })
        const rows = []
        for (const ch of chars) {
          ctx.clearRect(0, 0, 420, 170)
          ctx.font = `40px "${family}"`
          ctx.fillStyle = "#000"
          ctx.textBaseline = "alphabetic"
          ctx.fillText(ch, 20, 110)
          const data = ctx.getImageData(0, 0, 420, 170).data
          let ink = 0
          for (let i = 3; i < data.length; i += 4) if (data[i] > 64) ink++
          rows.push([ch.codePointAt(0), ink, Math.round(ctx.measureText(ch).width * 10) / 10])
        }
        document.fonts.delete(face)
        return { rows }
      } catch (error) {
        return { error: String(error) }
      }
    },
    { b64: bytes.toString("base64"), family, chars },
  )
}

const hex = (cp) => cp.toString(16).toUpperCase()

const webkitBrowser = await webkit.launch()
const chromiumBrowser = await chromium.launch()
const pages = {
  webkit: await (await webkitBrowser.newContext()).newPage(),
  chromium: await (await chromiumBrowser.newContext()).newPage(),
}
console.log("webkit", webkitBrowser.version(), "chromium", chromiumBrowser.version())

/* ---- part 1: page 566 in every variant ---- */
const index = await getJson(`${BASE}/fonts/pages/index.json`)
const chunk566 = await getJson(`${BASE}/data/pages/p566.json`)
const chars566 = charsOf(chunk566)
const variants = [
  ["deployed.woff2", await getBytes(`${BASE}/fonts/pages/${index["566"]}`)],
]
const wanted = [
  "orig-roundtrip.ttf",
  "dep-anchorfirst.ttf",
  "dep-anchorall.ttf",
  "dep-dropsmall.ttf",
  "anchorall.ttf",
  "dropsmall.ttf",
  "minimal.ttf",
  "v15.ttf",
]
for (const file of wanted) {
  try {
    variants.push([file, await readFile(path.join(VARIANTS, file))])
  } catch {
    // a variant the builder could not produce
  }
}
const extra = (await readdir(VARIANTS).catch(() => [])).filter(
  (file) => !wanted.includes(file) && file.endsWith(".ttf"),
)
for (const file of extra) variants.push([file, await readFile(path.join(VARIANTS, file))])

console.log(`== page 566: ${chars566.length} glyphs, focus U+${hex(FOCUS)}`)
for (const [name, bytes] of variants) {
  const parts = []
  for (const engine of ["webkit", "chromium"]) {
    const result = await probe(pages[engine], bytes, chars566)
    if (result.error) {
      parts.push(`${engine}: ERROR ${result.error.slice(0, 80)}`)
      continue
    }
    const blank = result.rows.filter(([, ink]) => ink < BLANK).map(([cp]) => hex(cp))
    const focus = result.rows.find(([cp]) => cp === FOCUS)
    parts.push(`${engine}: blank[${blank.join(",")}] focus ink ${focus?.[1]} w ${focus?.[2]}`)
  }
  console.log(`${name.padEnd(20)} ${parts.join(" | ")}`)
}

/* ---- part 2: every deployed page font, glyphs that paint nothing ---- */
// A whole-word glyph always has a non-zero advance, so a zero advance is a
// deliberate blank and not a defect.
console.log("== all 604 deployed page fonts: glyphs with an advance but no ink")
let affected = 0
let totalBlank = 0
const report = []
const pageNumbers = Array.from({ length: 604 }, (_, i) => i + 1)
for (let at = 0; at < pageNumbers.length; at += 12) {
  const batch = await Promise.all(
    pageNumbers.slice(at, at + 12).map(async (page) => {
      const id = String(page).padStart(3, "0")
      const [chunk, font] = await Promise.all([
        getJson(`${BASE}/data/pages/p${id}.json`),
        getBytes(`${BASE}/fonts/pages/${index[id]}`),
      ])
      return { page, chars: charsOf(chunk), font }
    }),
  )
  for (const { page, chars, font } of batch) {
    const result = await probe(pages.webkit, font, chars)
    if (result.error) {
      report.push(`page ${page}: error ${result.error}`)
      continue
    }
    const bad = result.rows.filter(([, ink, width]) => ink < BLANK && width > 1)
    if (bad.length > 0) {
      affected++
      totalBlank += bad.length
      report.push(`page ${page}: ${bad.map(([cp]) => hex(cp)).join(",")}`)
    }
  }
}
console.log(`pages affected: ${affected}, word glyphs with no ink: ${totalBlank}`)
for (const line of report.slice(0, 60)) console.log(line)
if (report.length > 60) console.log(`... ${report.length - 60} more pages`)

await webkitBrowser.close()
await chromiumBrowser.close()
