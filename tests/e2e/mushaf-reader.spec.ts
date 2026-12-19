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

test("sets a surah's name band on the previous page's last line, as the print does", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.getByRole("button", { name: "Show controls" }).click()
  const pageInput = page.getByLabel("Go to page")

  // Page 584 ends with 79:46; the name band of Surah Abasa (80) sits on its
  // last line, and its ayat start on the next page.
  await pageInput.fill("584")
  await pageInput.press("Enter")
  await page.waitForSelector('.sheet[data-page="584"] .mushaf.ready', { timeout: 20000 })
  const page584 = page.locator('.sheet[data-page="584"]')
  await expect(page584.locator(".m-line.m-surah")).toHaveCount(1)
  await expect(page584.locator('.m-word[data-s="80"]')).toHaveCount(0)

  // Page 585 opens with the basmalah on its first line, then 80:1.
  await page.getByRole("button", { name: "Show controls" }).click()
  await pageInput.fill("585")
  await pageInput.press("Enter")
  await page.waitForSelector('.sheet[data-page="585"] .mushaf.ready', { timeout: 20000 })
  const page585 = page.locator('.sheet[data-page="585"]')
  await expect(page585.locator(".m-line.m-surah")).toHaveCount(0)
  await expect(page585.locator(".m-line.m-basmalah")).toHaveCount(1)
  await expect(page585.locator('.m-word[data-s="80"][data-a="1"]').first()).toBeVisible()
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

test("hides the surah shortcut with the controls and keeps them hidden on a turn", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  const theme = page.getByRole("button", { name: "Change theme" })
  const surah = page.getByRole("button", { name: /Current surah:/ })
  const menu = page.getByRole("button", { name: "Show controls" })
  await expect(theme).toBeVisible()
  await expect(surah).toBeVisible()
  await expect(menu).toBeVisible()
  await expect(surah.locator("svg")).toBeVisible()

  await expect(theme).toBeHidden({ timeout: 5000 })
  await expect(surah).toBeHidden()
  await expect(menu).toBeHidden()
  // The idle controls leave no ellipsis behind to bring them back.
  await expect(page.getByRole("button", { name: "Show reader controls" })).toHaveCount(0)

  // A slide to the next page leaves the band hidden; no chrome pops up on a turn.
  await page.mouse.move(120, 420)
  await page.mouse.down()
  await page.mouse.move(300, 420, { steps: 6 })
  await page.mouse.up()
  await page.waitForSelector('.sheet[data-page="2"] .mushaf.ready')
  await expect(theme).toBeHidden()
  await expect(surah).toBeHidden()
  await expect(menu).toBeHidden()

  // A pointer back into the band brings it up again.
  await revealControls(page)
  await expect(theme).toBeVisible()
  await expect(surah).toBeVisible()
  await expect(menu).toBeVisible()

  await surah.click()
  const dialog = page.getByRole("dialog", { name: "Navigate" })
  await expect(dialog).toBeVisible()
  await page.getByRole("button", { name: "Close navigation" }).click()
  await expect(dialog).toBeHidden()
})

test("turns the page from a swipe anywhere on screen", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await revealControls(page)

  /** A horizontal swipe to the next page, started at y on the window. */
  const swipe = async (y: number, from: number, to: number): Promise<void> => {
    await page.mouse.move(from, y)
    await page.mouse.down()
    await page.mouse.move(to, y, { steps: 6 })
    await page.mouse.up()
  }

  // From the toolbar band at the window's top, clear of its buttons.
  await swipe(4, 120, 300)
  await page.waitForSelector('.sheet[data-page="2"] .mushaf.ready')
  // From the window's foot, below the printed page.
  await swipe(840, 120, 300)
  await page.waitForSelector('.sheet[data-page="3"] .mushaf.ready')

  // A drag that starts on a control stays with the control.
  await revealControls(page)
  const theme = page.getByRole("button", { name: "Change theme" })
  await expect(theme).toBeVisible()
  const box = await theme.boundingBox()
  expect(box).not.toBeNull()
  if (!box) throw new Error("Theme button was not laid out")
  await swipe(box.y + box.height / 2, box.x + box.width / 2, box.x + box.width / 2 + 180)
  await page.waitForTimeout(400)
  await expect(page.locator('.sheet[data-page="3"]')).toBeVisible()

  // A swipe inside the open menu leaves the page where it is.
  await revealControls(page)
  await page.getByRole("button", { name: "Show controls" }).click()
  await expect(page.getByRole("button", { name: "Close menu" })).toBeVisible()
  await swipe(420, 120, 300)
  await page.waitForTimeout(400)
  await expect(page.locator('.sheet[data-page="3"]')).toBeVisible()
})

test("fills the window from top to bottom, with the chrome over the page", async ({ page }) => {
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
    const mushaf = document.querySelector<HTMLElement>('.sheet[data-page="3"] .mushaf')
    const folio = document.querySelector<HTMLElement>('.sheet[data-page="3"] .folio')
    const theme = document.querySelector<HTMLElement>('button[aria-label="Change theme"]')
    const settings = document.querySelector<HTMLElement>('button[aria-label="Show controls"]')
    const firstLine = document.querySelector<HTMLElement>('.sheet[data-page="3"] .m-line.m-ayah')
    const lastLine = lines.at(-1)
    if (!toolbar || !main || !stage || !sheet || !mushaf || !firstLine || !lastLine) return null
    if (!folio || !theme || !settings) return null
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
      mushaf: bounds(mushaf),
      firstLine: bounds(firstLine),
      lastLine: bounds(lastLine),
      folio: bounds(folio),
      theme: bounds(theme),
      settings: bounds(settings),
      reserveTop: getComputedStyle(main).paddingTop,
      reserveBottom: getComputedStyle(main).paddingBottom,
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
  // The stage is the whole window: the toolbar, the surah pill and the docks
  // float over the page instead of taking bands around it.
  expect(metrics.main.top).toBeCloseTo(metrics.toolbar.top, 0)
  expect(metrics.reserveTop).toBe("0px")
  expect(metrics.reserveBottom).toBe("0px")
  // The printed page runs from the window's top to its foot.
  expect(metrics.sheet.top).toBeCloseTo(metrics.main.top, 0)
  expect(metrics.main.bottom - metrics.sheet.bottom).toBeLessThanOrEqual(1)
  // The block starts at the top, under the pill, and its last line reaches the
  // folio instead of stopping short of it.
  expect(metrics.firstLine.top - metrics.stage.top).toBeLessThanOrEqual(3)
  expect(metrics.lastLine.bottom - metrics.stage.top).toBeGreaterThan(
    (metrics.stage.bottom - metrics.stage.top) * 0.9,
  )
  // The folio stays on the page, below the last printed line.
  expect(metrics.folio.top).toBeGreaterThanOrEqual(metrics.lastLine.bottom)
  expect(metrics.folio.bottom).toBeLessThanOrEqual(metrics.main.bottom + 1)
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
  // A slide to the next page leaves the band hidden, as asked.
  await page.mouse.move(120, 300)
  await page.mouse.down()
  await page.mouse.move(300, 300, { steps: 6 })
  await page.mouse.up()
  await page.waitForSelector('.sheet[data-page="4"] .mushaf.ready')
  const pill = page.getByRole("button", { name: /Current surah:/ })
  await expect(pill).toBeHidden()

  // A pointer over the top band brings the pill up, still over the page.
  await revealControls(page)
  await expect(pill).toBeVisible()
  const pillBox = await pill.boundingBox()
  expect(pillBox).not.toBeNull()
  if (!pillBox) throw new Error("Surah pill was not laid out")
  expect(pillBox.y).toBeGreaterThanOrEqual(metrics.toolbar.top)
  expect(pillBox.y + pillBox.height).toBeLessThanOrEqual(metrics.toolbar.bottom)
  expect(
    await page.locator("main").evaluate((element) => element.getBoundingClientRect().top),
  ).toBe(mainTop)
})

test("tightens the line grid on a short phone without clipping", async ({ page }) => {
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
  expect(result?.ratio).toBe("1.5")
  // Nothing is reserved above or below the page, so it spans the window.
  expect(result?.padTop).toBe("0px")
  expect(result?.padBottom).toBe("0px")
  expect(result?.stageHeight).toBeCloseTo(667, 0)
  expect(result?.fontSize).toBeGreaterThan(28)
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
