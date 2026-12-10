import { expect, test } from "@playwright/test"
import { revealControls } from "./helpers"

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" })

test("shows one Mushaf page and slides between pages with a swipe", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  const pageOne = page.locator('.sheet[data-page="1"]')
  await expect(pageOne).toBeVisible()
  await expect(page.locator(".sheet")).toHaveCount(1)
  const gutters = await pageOne.evaluate((sheet) => {
    const style = getComputedStyle(sheet)
    return {
      left: Number.parseFloat(style.paddingLeft),
      right: Number.parseFloat(style.paddingRight),
    }
  })
  expect(gutters.right).toBeGreaterThan(gutters.left)
  await revealControls(page)
  await expect(page.getByRole("button", { name: "Show controls" })).toBeVisible()
  await page.getByRole("button", { name: "Show controls" }).click()
  await expect(page.getByRole("button", { name: "Close menu" })).toBeVisible()
  await page.getByRole("button", { name: "Close menu" }).click()
  await revealControls(page)
  await expect(page.getByRole("button", { name: "Show controls" })).toBeVisible()

  const main = await page.locator("main").boundingBox()
  expect(main).not.toBeNull()
  if (!main) throw new Error("Reader viewport was not laid out")
  const startForward = main.x + main.width * 0.2
  const endForward = main.x + main.width * 0.55
  const y = main.y + main.height * 0.5

  await page.mouse.move(startForward, y)
  await page.mouse.down()
  await page.mouse.move(endForward, y, { steps: 5 })
  await page.mouse.up()
  await expect(page.locator('.sheet[data-page="2"]')).toBeVisible()
  await expect(page.locator(".sheet")).toHaveCount(1)

  const startBackward = main.x + main.width * 0.8
  const endBackward = main.x + main.width * 0.45
  await page.mouse.move(startBackward, y)
  await page.mouse.down()
  await page.mouse.move(endBackward, y, { steps: 5 })
  await page.mouse.up()
  await expect(pageOne).toBeVisible()
  await expect(page.locator(".sheet")).toHaveCount(1)
})

test("frames the surah header with the traced decal", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  const header = page.locator('.sheet[data-page="1"] .m-surah')
  const standard = header.locator(".surah-decal__standard path")
  const wide = header.locator(".surah-decal__wide path")
  await expect(standard).toHaveAttribute("d", /^M/)
  await expect(wide).toHaveAttribute("d", /^M/)
  await expect(header.locator(".surah-decal svg text")).toHaveCount(0)
  const ink = await wide.evaluate((element) => {
    const path = element as SVGPathElement
    const box = path.getBBox()
    return { top: box.y, bottom: box.y + box.height }
  })
  // No stray flourishes above or below the ruled frame.
  expect(ink.top).toBeGreaterThan(14)
  expect(ink.bottom).toBeLessThan(190)
  await expect(header.locator(".surah-title .ph-surah")).toBeVisible()

  // On phones the pre-widened single path reaches both margins; the standard
  // path is hidden, so there is no second set of rules to fall out of alignment.
  await expect(header.locator(".surah-decal__standard")).toBeHidden()
  await expect(header.locator(".surah-decal__wide")).toBeVisible()

  const line = await header.boundingBox()
  const decal = await header.locator(".surah-decal").boundingBox()
  const wideBox = await header.locator(".surah-decal__wide").boundingBox()
  const name = await header.locator(".ph-surah").boundingBox()
  expect(line).not.toBeNull()
  expect(decal).not.toBeNull()
  expect(wideBox).not.toBeNull()
  expect(name).not.toBeNull()
  if (!line || !decal || !wideBox || !name) {
    throw new Error("Surah header was not laid out")
  }
  expect(decal.height).toBeLessThanOrEqual(line.height + 1)
  expect(wideBox.x).toBeCloseTo(line.x, 0)
  expect(wideBox.width).toBeCloseTo(line.width, 0)
  // The name must sit inside the frame, not over the ruled border.
  expect(name.x).toBeGreaterThanOrEqual(decal.x + decal.width * 0.15)
  expect(name.x + name.width).toBeLessThanOrEqual(decal.x + decal.width * 0.85)
})

test("frames a full-page surah opening without stretching its ornaments", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  const header = page.locator('.sheet[data-page="1"] .m-surah')
  await expect(header.locator(".surah-decal__standard")).toBeVisible()
  await expect(header.locator(".surah-decal__wide")).toBeHidden()
  const svg = header.locator(".surah-decal__standard")
  await expect(svg).toHaveAttribute("preserveAspectRatio", "xMidYMid meet")
  const decal = await header.locator(".surah-decal").boundingBox()
  expect(decal).not.toBeNull()
  if (!decal) throw new Error("Surah decal was not laid out")
  // The traced source is 742 × 223; neither axis may be stretched.
  expect(decal.width / decal.height).toBeCloseTo(742 / 223, 2)
})

test("stacks the framed surah name above its basmalah", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("qm.page", "77"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="77"] .mushaf.ready')

  const opening = page.locator('.sheet[data-page="77"] .m-opening')
  await expect(opening.locator(".surah-decal")).toBeVisible()
  await expect(opening.locator(".surah-decal__standard path")).toHaveAttribute("d", /^M/)
  await expect(opening.locator(".surah-decal__wide path")).toHaveAttribute("d", /^M/)
  await expect(opening.locator(".surah-decal svg text")).toHaveCount(0)
  await expect(opening.locator(".ph-surah")).not.toBeEmpty()
  await expect(opening.locator(".m-basmalah-run")).toBeVisible()

  // The stacked opening uses the same pre-widened frame as a standard surah:
  // its rules reach both margins on a phone, without stretching the ornaments.
  await expect(opening.locator(".surah-decal__standard")).toBeHidden()
  await expect(opening.locator(".surah-decal__wide")).toBeVisible()
  const line = await opening.boundingBox()
  const decal = await opening.locator(".surah-decal").boundingBox()
  const wideBox = await opening.locator(".surah-decal__wide").boundingBox()
  const name = await opening.locator(".ph-surah").boundingBox()
  const basmalah = await opening.locator(".m-basmalah-run").boundingBox()
  expect(line).not.toBeNull()
  expect(decal).not.toBeNull()
  expect(wideBox).not.toBeNull()
  expect(name).not.toBeNull()
  expect(basmalah).not.toBeNull()
  if (!line || !decal || !wideBox || !name || !basmalah) {
    throw new Error("Surah opening was not laid out")
  }
  expect(decal.width).toBeCloseTo(line.width, 0)
  expect(wideBox.x).toBeCloseTo(line.x, 0)
  expect(wideBox.width).toBeCloseTo(line.width, 0)
  for (const box of [decal, basmalah]) {
    expect(box.x).toBeGreaterThanOrEqual(line.x - 1)
    expect(box.x + box.width).toBeLessThanOrEqual(line.x + line.width + 1)
  }
  expect(name.x).toBeGreaterThan(decal.x)
  expect(name.x + name.width).toBeLessThan(decal.x + decal.width)
  expect(decal.y + decal.height).toBeLessThanOrEqual(basmalah.y + 1)
})

test("sizes a shared opening frame like a standard surah frame", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  const standard = await page.locator('.sheet[data-page="1"] .m-surah .surah-decal').boundingBox()

  await page.addInitScript(() => localStorage.setItem("qm.page", "77"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="77"] .mushaf.ready')
  const opening = page.locator('.sheet[data-page="77"] .m-opening')
  await expect(opening.locator(".surah-decal__standard")).toBeVisible()
  await expect(opening.locator(".surah-decal__wide")).toBeHidden()
  const shared = await opening.locator(".surah-decal").boundingBox()
  const name = await opening.locator(".ph-surah").boundingBox()
  expect(standard).not.toBeNull()
  expect(shared).not.toBeNull()
  expect(name).not.toBeNull()
  if (!standard || !shared || !name) throw new Error("Surah frames were not laid out")
  expect(shared.width).toBeCloseTo(standard.width, 0)
  expect(shared.height).toBeCloseTo(standard.height, 0)
  expect(shared.width / shared.height).toBeCloseTo(742 / 223, 2)
  expect(name.x).toBeGreaterThan(shared.x + shared.width * 0.15)
  expect(name.x + name.width).toBeLessThan(shared.x + shared.width * 0.85)

  // The folio stays on the page; the opening stack fits above it and nothing
  // is clipped.
  await expect(page.locator(".sheet-foot")).toHaveCount(1)
  await expect(page.locator(".folio")).toBeVisible()
  const footer = await page.locator(".sheet-foot").boundingBox()
  const folio = await page.locator(".folio").boundingBox()
  expect(footer).not.toBeNull()
  expect(folio).not.toBeNull()
  if (!footer || !folio) throw new Error("Mushaf folio was not laid out")
  expect(folio.x + folio.width).toBeCloseTo(footer.x + footer.width, 0)
  const fit = await page.locator('.sheet[data-page="77"]').evaluate((sheet) => {
    const mushaf = sheet.querySelector<HTMLElement>(".mushaf")
    const stage = document.querySelector<HTMLElement>(".page-stage")
    const lines = [...(mushaf?.querySelectorAll<HTMLElement>(".m-line") ?? [])]
    const words = [...(mushaf?.querySelectorAll<HTMLElement>(".m-word") ?? [])]
    if (!mushaf || !stage || lines.length === 0) return null
    const last = lines.at(-1)?.getBoundingClientRect()
    return {
      footGap: last ? mushaf.getBoundingClientRect().bottom - last.bottom : -1,
      clipped: words.filter(
        (word) => word.getBoundingClientRect().bottom > stage.getBoundingClientRect().bottom + 1,
      ).length,
    }
  })
  expect(fit).not.toBeNull()
  expect(fit?.footGap).toBeCloseTo(0, 0)
  expect(fit?.clipped).toBe(0)
})

test("shows the revelation mark beside surah names in navigation", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await expect(page.locator(".sheet .revelation-mark")).toHaveCount(0)

  await revealControls(page)
  await page.getByRole("button", { name: /Current surah:/ }).click()
  const dialog = page.getByRole("dialog", { name: "Navigate" })
  await expect(dialog).toBeVisible()

  const firstRow = dialog.locator(".nav-item").first()
  await expect(firstRow.locator(".nav-item__index")).toHaveText("1")
  const marks = await firstRow.evaluate((row) => {
    const style = (selector: string) => {
      const element = row.querySelector<HTMLElement>(selector)
      if (!element) return null
      const computed = getComputedStyle(element)
      return { background: computed.backgroundColor, border: computed.borderTopWidth }
    }
    return { index: style(".nav-item__index"), hero: style(".nav-item__hero") }
  })
  // Neither the number nor the Arabic name carries a marker; the row does.
  expect(marks).toEqual({
    index: { background: "rgba(0, 0, 0, 0)", border: "0px" },
    hero: { background: "rgba(0, 0, 0, 0)", border: "0px" },
  })
  await expect(firstRow.locator(".nav-item__body > div, .nav-item__body > span")).toHaveCount(2)
  await expect(firstRow.locator(".nav-item__preview")).toBeVisible()
  await expect(firstRow.locator(".nav-item__hero")).toBeVisible()
  await expect(firstRow.locator(".nav-item__hero")).toHaveCSS("font-family", /SuraNames/)
  await expect(firstRow.locator(".revelation-mark")).toHaveCount(1)
  await expect(firstRow.locator('.revelation-mark[aria-label*="Makkah"]')).toHaveCount(1)
  await expect(firstRow).toHaveAttribute("aria-current", "true")
  await expect(page.locator(".sheet .revelation-mark")).toHaveCount(0)
  await expect(page.locator("#reader-menu .revelation-mark")).toHaveCount(0)

  await page.getByRole("button", { name: "Close navigation" }).click()
  await expect(dialog).toBeHidden()
})

test("scrolls the surah list to the current surah", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("qm.page", "100"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="100"] .mushaf.ready')

  await revealControls(page)
  await page.getByRole("button", { name: /Current surah:/ }).click()
  const dialog = page.getByRole("dialog", { name: "Navigate" })
  await expect(dialog).toBeVisible()

  const active = dialog.locator('.nav-item[aria-current="true"]')
  await expect(active).toBeVisible()
  await expect(active.locator(".nav-item__index")).not.toHaveText("1")

  const list = dialog.locator(".nav-list")
  const listBox = await list.boundingBox()
  const activeBox = await active.boundingBox()
  expect(listBox).not.toBeNull()
  expect(activeBox).not.toBeNull()
  if (!listBox || !activeBox) throw new Error("Navigation list was not laid out")
  expect(activeBox.y).toBeGreaterThanOrEqual(listBox.y - 1)
  expect(activeBox.y + activeBox.height).toBeLessThanOrEqual(listBox.y + listBox.height + 1)
})

test("centres every ayah line on the opening folios", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })

  for (const target of [1, 2]) {
    if (target === 2) {
      await page.keyboard.press("ArrowLeft")
      await page.waitForSelector('.sheet[data-page="2"] .mushaf.ready')
    } else {
      await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
    }
    expect(
      await page.locator(`.sheet[data-page="${target}"] .m-line.m-ayah:not(.m-short)`).count(),
    ).toBe(0)

    const stretched = await page.evaluate((pageNumber) => {
      const sheet = document.querySelector<HTMLElement>(`.sheet[data-page="${pageNumber}"] .mushaf`)
      if (!sheet) return true
      const measure = sheet.getBoundingClientRect().width
      return [...sheet.querySelectorAll<HTMLElement>(".m-ayah")].some((line) => {
        const words = [...line.querySelectorAll<HTMLElement>(".m-word")]
        if (words.length === 0) return false
        const boxes = words.map((word) => word.getBoundingClientRect())
        const left = Math.min(...boxes.map((box) => box.left))
        const right = Math.max(...boxes.map((box) => box.right))
        return (right - left) / measure > 0.8
      })
    }, target)
    expect(stretched, `page ${target} has a line pulled to both margins`).toBe(false)
  }
})

test("keeps the last folios' words at their printed spacing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.keyboard.press("End")
  await page.waitForSelector('.sheet[data-page="604"] .mushaf.ready')

  const lines = await page.locator('.sheet[data-page="604"]').evaluate((sheet) => {
    return [...sheet.querySelectorAll<HTMLElement>(".m-line.m-ayah")].map((line, index) => {
      const words = [...line.querySelectorAll<HTMLElement>(".m-word")].map((word) =>
        word.getBoundingClientRect(),
      )
      if (words.length === 0) return { index: index + 1, gaps: [] as number[], insets: 0 }
      const box = line.getBoundingClientRect()
      const style = getComputedStyle(line)
      const left = box.left + (Number.parseFloat(style.paddingLeft) || 0)
      const right = box.right - (Number.parseFloat(style.paddingRight) || 0)
      const gaps: number[] = []
      for (let at = 1; at < words.length; at++) {
        const previous = words[at - 1]!
        const current = words[at]!
        gaps.push(Math.max(previous.left, current.left) - Math.min(previous.right, current.right))
      }
      return {
        index: index + 1,
        gaps,
        insets: Math.abs(
          Math.min(...words.map((word) => word.left)) -
            left -
            (right - Math.max(...words.map((word) => word.right))),
        ),
      }
    })
  })

  expect(lines.length).toBeGreaterThan(0)
  for (const line of lines) {
    // The short surahs keep the gaps they were printed with, as on the opening
    // folios: the line is centred and its words are never spread to fill it.
    expect(line.insets, `line ${line.index} centred`).toBeLessThanOrEqual(1.5)
    for (const gap of line.gaps) {
      expect(gap, `line ${line.index} word gap`).toBeLessThanOrEqual(6)
    }
  }
})

test("keeps Mushaf sizing stable and lets the selection dock move on a short window", async ({
  page,
}) => {
  const width = 900
  const height = 600
  await page.setViewportSize({ width, height })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  const measureLayout = () =>
    page.evaluate(() => {
      const main = document.querySelector<HTMLElement>("main")
      const stage = document.querySelector<HTMLElement>(".page-stage")
      const mushaf = document.querySelector<HTMLElement>('.sheet[data-page="1"] .mushaf')
      if (!main || !stage || !mushaf) return null
      return {
        mainHeight: main.getBoundingClientRect().height,
        stageHeight: stage.getBoundingClientRect().height,
        fontSize: Number.parseFloat(getComputedStyle(mushaf).fontSize),
      }
    })
  const before = await measureLayout()
  expect(before).not.toBeNull()
  if (!before) throw new Error("Mushaf was not laid out before selection")

  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  const dock = page.getByRole("status")
  await expect(dock).toBeVisible()
  await expect(dock).toContainText("1:1 selected")
  const after = await measureLayout()
  expect(after).not.toBeNull()
  if (!after) throw new Error("Mushaf was not laid out after selection")
  expect(Math.abs(after.mainHeight - before.mainHeight)).toBeLessThan(1)
  expect(Math.abs(after.stageHeight - before.stageHeight)).toBeLessThan(1)
  expect(after.fontSize).toBeCloseTo(before.fontSize, 2)

  const defaultBox = await dock.boundingBox()
  const handle = page.getByRole("button", { name: "Move selection dock" })
  const handleBox = await handle.boundingBox()
  expect(defaultBox).not.toBeNull()
  expect(handleBox).not.toBeNull()
  if (!defaultBox || !handleBox) throw new Error("Selection dock or drag handle was not laid out")
  expect(defaultBox.x).toBeGreaterThanOrEqual(0)
  expect(defaultBox.x + defaultBox.width).toBeLessThanOrEqual(width)
  expect(defaultBox.y + defaultBox.height).toBeLessThanOrEqual(height)

  const startX = handleBox.x + handleBox.width / 2
  const startY = handleBox.y + handleBox.height / 2
  await page.mouse.move(startX, startY)
  await page.mouse.down()
  await page.mouse.move(20, 180, { steps: 6 })
  await page.mouse.up()

  const movedBox = await dock.boundingBox()
  expect(movedBox).not.toBeNull()
  if (!movedBox) throw new Error("Selection dock did not remain visible after dragging")
  expect(movedBox.x).toBeLessThan(defaultBox.x)
  expect(movedBox.y).toBeLessThan(defaultBox.y)
  expect(movedBox.x).toBeGreaterThanOrEqual(0)
  expect(movedBox.y).toBeGreaterThanOrEqual(0)
  expect(movedBox.x + movedBox.width).toBeLessThanOrEqual(width)
  expect(movedBox.y + movedBox.height).toBeLessThanOrEqual(height)

  await handle.focus()
  await page.keyboard.press("ArrowRight")
  const nudgedBox = await dock.boundingBox()
  expect(nudgedBox).not.toBeNull()
  if (!nudgedBox) throw new Error("Selection dock did not move with the keyboard")
  expect(nudgedBox.x).toBeGreaterThan(movedBox.x)
  await expect(page.locator('.sheet[data-page="1"]')).toBeVisible()

  await page.getByRole("button", { name: "More selection actions" }).click()
  await expect(page.getByRole("group", { name: "More selection actions" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Copy selection" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Bookmark selection" })).toBeVisible()
  await page.getByRole("button", { name: "Clear selection" }).click()
  await expect(dock).toBeHidden()

  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  await expect(dock).toBeVisible()
  const resetBox = await dock.boundingBox()
  expect(resetBox).not.toBeNull()
  if (!resetBox) throw new Error("Selection dock was not laid out after reopening the reader")
  expect(resetBox.x).toBeCloseTo(defaultBox.x, 0)
  expect(resetBox.y).toBeCloseTo(defaultBox.y, 0)
})

test("hides the surah shortcut with the controls and reveals them from an ellipsis", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  const theme = page.getByRole("button", { name: "Change theme" })
  const surah = page.getByRole("button", { name: /Current surah:/ })
  const menu = page.getByRole("button", { name: "Show controls" })
  const reveal = page.getByRole("button", { name: "Show reader controls" })
  await expect(theme).toBeVisible()
  await expect(surah).toBeVisible()
  await expect(menu).toBeVisible()
  await expect(surah.locator("svg")).toBeVisible()

  await expect(theme).toBeHidden({ timeout: 5000 })
  await expect(surah).toBeHidden()
  await expect(menu).toBeHidden()
  await expect(reveal).toBeVisible()
  await expect(reveal.locator("circle")).toHaveCount(3)

  await reveal.click()
  await expect(theme).toBeVisible()
  await expect(surah).toBeVisible()
  await expect(menu).toBeVisible()

  await surah.click()
  const dialog = page.getByRole("dialog", { name: "Navigate" })
  await expect(dialog).toBeVisible()
  await page.getByRole("button", { name: "Close navigation" }).click()
  await expect(dialog).toBeHidden()
})

test("floats the toolbar over the page and leaves the docks their room", async ({ page }) => {
  await page.setViewportSize({ width: 357, height: 589 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "3"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="3"] .mushaf.ready')

  const metrics = await page.evaluate(() => {
    const toolbar = document.querySelector<HTMLElement>("[data-reader-toolbar]")
    const main = document.querySelector<HTMLElement>("main")
    const stage = document.querySelector<HTMLElement>(".page-stage")
    const lines = [
      ...document.querySelectorAll<HTMLElement>('.sheet[data-page="3"] .m-line.m-ayah'),
    ]
    const words = [...document.querySelectorAll<HTMLElement>('.sheet[data-page="3"] .m-word')]
    const sheet = document.querySelector<HTMLElement>('.sheet[data-page="3"]')
    const folio = document.querySelector<HTMLElement>('.sheet[data-page="3"] .folio')
    const theme = document.querySelector<HTMLElement>('button[aria-label="Change theme"]')
    const settings = document.querySelector<HTMLElement>('button[aria-label="Show controls"]')
    const firstLine = lines[0]
    const lastLine = lines.at(-1)
    if (!toolbar || !main || !stage || !sheet || !firstLine || !lastLine || !folio) return null
    if (!theme || !settings) return null
    const bounds = (element: HTMLElement) => {
      const rect = element.getBoundingClientRect()
      return { top: rect.top, bottom: rect.bottom }
    }
    const stageBox = stage.getBoundingClientRect()
    return {
      toolbar: bounds(toolbar),
      main: bounds(main),
      stage: bounds(stage),
      sheet: bounds(sheet),
      firstLine: bounds(firstLine),
      lastLine: bounds(lastLine),
      folio: bounds(folio),
      theme: bounds(theme),
      settings: bounds(settings),
      reserve: getComputedStyle(main).paddingBottom,
      themeBackground: getComputedStyle(theme).backgroundColor,
      settingsBackground: getComputedStyle(settings).backgroundColor,
      clipped: words.filter((word) => {
        const rect = word.getBoundingClientRect()
        return rect.top < stageBox.top - 1 || rect.bottom > stageBox.bottom + 1
      }).length,
    }
  })

  expect(metrics).not.toBeNull()
  if (!metrics) throw new Error("Reader toolbar or the printed page was not laid out")
  // The band floats: the sheet starts at the window's top, so the surah pill
  // covers the printed page's first line (intended) and no bar is reserved.
  expect(metrics.main.top).toBeCloseTo(metrics.toolbar.top, 0)
  expect(metrics.sheet.top).toBeCloseTo(metrics.main.top, 0)
  expect(metrics.toolbar.bottom).toBeGreaterThan(metrics.sheet.top + 1)
  // The player docks at the bottom, so that room stays clear of the print.
  expect(metrics.reserve).toBe("56px")
  expect(metrics.lastLine.bottom).toBeLessThanOrEqual(metrics.main.bottom - 56 + 1)
  expect(metrics.folio.bottom).toBeLessThanOrEqual(metrics.main.bottom - 52 + 1)
  expect(metrics.clipped).toBe(0)
  for (const button of [metrics.theme, metrics.settings]) {
    expect(button.top).toBeGreaterThanOrEqual(metrics.toolbar.top)
    expect(button.bottom).toBeLessThanOrEqual(metrics.toolbar.bottom)
  }
  // Legible over the page's ink.
  expect(metrics.themeBackground).not.toBe("rgba(0, 0, 0, 0)")
  expect(metrics.settingsBackground).not.toBe("rgba(0, 0, 0, 0)")

  const mainTop = metrics.main.top
  await expect(page.getByRole("button", { name: "Change theme" })).toBeHidden({ timeout: 5000 })
  await expect(page.getByRole("button", { name: /Current surah:/ })).toBeHidden()
  const reveal = page.getByRole("button", { name: "Show reader controls" })
  await expect(reveal).toBeVisible()
  const indicator = await reveal.boundingBox()
  expect(indicator).not.toBeNull()
  if (!indicator) throw new Error("Hidden-controls indicator was not laid out")
  expect(indicator.y).toBeGreaterThanOrEqual(metrics.toolbar.top)
  expect(indicator.y + indicator.height).toBeLessThanOrEqual(metrics.toolbar.bottom)
  expect(
    await page.locator("main").evaluate((element) => element.getBoundingClientRect().top),
  ).toBe(mainTop)
})

test("keeps the print's line grid on a short phone without clipping", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "100"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="100"] .mushaf.ready')

  const result = await page.locator('.sheet[data-page="100"]').evaluate((sheet) => {
    const mushaf = sheet.querySelector<HTMLElement>(".mushaf")
    const stage = document.querySelector<HTMLElement>(".page-stage")
    const main = document.querySelector<HTMLElement>("main")
    if (!mushaf || !stage || !main) return null
    const box = stage.getBoundingClientRect()
    const words = [...mushaf.querySelectorAll<HTMLElement>(".m-word")]
    return {
      ratio: sheet.style.getPropertyValue("--m-line-ratio").trim(),
      padTop: getComputedStyle(main).paddingTop,
      padBottom: getComputedStyle(main).paddingBottom,
      stageHeight: box.height,
      fontSize: Number.parseFloat(getComputedStyle(mushaf).fontSize),
      clipped: words.filter((word) => {
        const rect = word.getBoundingClientRect()
        return rect.top < box.top - 1 || rect.bottom > box.bottom + 1
      }).length,
    }
  })
  expect(result).not.toBeNull()
  expect(result?.ratio).toBe("1.6")
  expect(result?.padTop).toBe("0px")
  // The docked player keeps 3.5rem at the bottom of the window.
  expect(result?.padBottom).toBe("56px")
  expect(result?.stageHeight).toBeCloseTo(667 - 56, 0)
  // The printed measure fills the stage width, less the sheet's 10px sides.
  expect(result?.fontSize).toBeCloseTo((375 - 10) / (19.76 + 0.3), 1)
  expect(result?.clipped).toBe(0)
})

test("keeps selected ink in the accent with a stored typography setting", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 659 })
  await page.addInitScript(() => {
    localStorage.setItem("qm.page", "554")
    localStorage.setItem(
      "qm.typography",
      JSON.stringify({ lineRatio: 1.8, wordGapEm: 0, align: "justify" }),
    )
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="554"] .mushaf.ready')

  const word = page
    .locator('.sheet[data-page="554"] .m-line.m-ayah')
    .nth(3)
    .locator(".m-word")
    .first()
  await word.click()
  const start = page.locator('.sheet[data-page="554"] .m-word.m-pending').first()
  await expect(start).toBeVisible()

  const measured = await start.evaluate((node) => {
    const element = node as HTMLElement
    const sheet = element.closest<HTMLElement>(".sheet")
    if (!sheet) return null
    const sample = document.createElement("span")
    sample.style.color = "var(--accent)"
    document.body.append(sample)
    const accent = getComputedStyle(sample).color
    sample.remove()
    return {
      ratio: getComputedStyle(sheet).getPropertyValue("--m-line-ratio").trim(),
      selected: element.classList.contains("m-selected"),
      color: getComputedStyle(element).color,
      accent,
    }
  })

  expect(measured, "selection measured on a settled sheet").not.toBeNull()
  expect(measured?.ratio).toBe("1.8")
  expect(measured?.selected).toBe(true)
  expect(measured?.color).toBe(measured?.accent)
})
