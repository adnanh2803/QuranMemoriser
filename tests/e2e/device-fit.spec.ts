import { expect, type Page, test } from "@playwright/test"
import { inkEdgeGaps, inkPixelCount } from "./helpers"

test.use({ serviceWorkers: "block" })

const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
]

async function goTo(page: Page, target: number): Promise<void> {
  if (target === 1) {
    await page.keyboard.press("Home")
  } else if (target === 604) {
    await page.keyboard.press("End")
  } else {
    await page.keyboard.press("Home")
    await page.waitForTimeout(350)
    for (let at = 1; at < target; at++) {
      await page.keyboard.press("ArrowLeft")
      await page.waitForTimeout(350)
    }
  }
  await page.waitForSelector(`.sheet[data-page="${target}"] .mushaf.ready`)
  await page.waitForFunction(
    (pageNumber) =>
      document
        .querySelector<HTMLElement>(`.sheet[data-page="${pageNumber}"]`)
        ?.style.getPropertyValue("--m-size") !== "",
    target,
  )
  // A fly transition leaves the sheet translated for ~240ms. Measuring inside
  // that window reports a false edge gap on every line.
  await page.waitForFunction(() =>
    [...document.querySelectorAll<HTMLElement>(".page-slide")].every(
      (slide) => slide.getAnimations().length === 0,
    ),
  )
}

/** Every glyph must sit inside the clipped stage, on every device and page. */
for (const viewport of viewports) {
  test(`sheet fits the stage on ${viewport.name}`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
    })
    const page = await context.newPage()
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

    for (const target of [1, 3, 604]) {
      await goTo(page, target)
      const result = await page.evaluate((pageNumber) => {
        const sheet = document.querySelector<HTMLElement>(`.sheet[data-page="${pageNumber}"]`)
        const stage = document.querySelector<HTMLElement>(".page-stage")
        const words = [...(sheet?.querySelectorAll<HTMLElement>(".m-word") ?? [])]
        if (!sheet || !stage) return null
        const mushaf = sheet.querySelector<HTMLElement>(".mushaf")
        if (!mushaf) return null
        const stageRect = stage.getBoundingClientRect()
        return {
          clipped: words.filter((word) => {
            const rect = word.getBoundingClientRect()
            return rect.top < stageRect.top - 1 || rect.bottom > stageRect.bottom + 1
          }).length,
          horizontallyClipped: words.filter((word) => {
            const rect = word.getBoundingClientRect()
            return rect.left < stageRect.left - 1 || rect.right > stageRect.right + 1
          }).length,
          sheetHeight: Math.round(sheet.getBoundingClientRect().height),
          stageHeight: Math.round(stageRect.height),
          fontSize: getComputedStyle(mushaf).fontSize,
        }
      }, target)

      expect(result, `page ${target} rendered`).not.toBeNull()
      expect(result?.clipped, `clipped words on page ${target}`).toBe(0)
      expect(
        result?.horizontallyClipped,
        `words past the side of the stage on page ${target}`,
      ).toBe(0)
      if (viewport.name === "mobile") {
        // The printed measure fills the stage, less the sheet's 2px sides, so
        // one glyph size serves every line on every page.
        expect(
          Number.parseFloat(result?.fontSize ?? "0"),
          `type fills the measure on page ${target}`,
        ).toBeCloseTo((390 - 2) / (19.76 + 0.3), 0)
      }
      expect(result?.sheetHeight, `sheet taller than stage on page ${target}`).toBeLessThanOrEqual(
        (result?.stageHeight ?? 0) + 1,
      )
    }
    await context.close()
  })
}

test("keeps one glyph size on every page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  const sizes: number[] = []
  for (const target of [4, 604]) {
    await goTo(page, target)
    sizes.push(
      await page.locator(`.sheet[data-page="${target}"]`).evaluate((sheet) => {
        const word = sheet.querySelector<HTMLElement>(".m-word")
        return word ? Number.parseFloat(getComputedStyle(word).fontSize) : 0
      }),
    )
  }

  // The printed page has one type size: the short surahs of the last folios are
  // not drawn larger than the full lines of the rest, as they were when the fit
  // sized the sheet by a tighter measure than the print's own.
  const [body, last] = sizes
  expect(body ?? 0, "body word measured").toBeGreaterThan(0)
  expect(last ?? 0, "last folio word measured").toBeGreaterThan(0)
  expect(Math.abs((last ?? 0) - (body ?? 0)), "one glyph size").toBeLessThanOrEqual(0.5)
})

test("keeps the print's rows and centres the page on a tall phone", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "4"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="4"] .mushaf.ready')
  // Let the overlay controls idle away so only the mushaf ink is measured.
  await page.waitForTimeout(2800)

  const result = await page.locator('.sheet[data-page="4"]').evaluate((sheet) => {
    const stage = document.querySelector<HTMLElement>(".page-stage")
    const mushaf = sheet.querySelector<HTMLElement>(".mushaf")
    if (!stage || !mushaf) return null
    const lines = [...sheet.querySelectorAll<HTMLElement>(".m-line.m-ayah")]
    if (lines.length === 0) return null
    const size = Number.parseFloat(getComputedStyle(mushaf).fontSize)
    const boxes = lines.map((line) => line.getBoundingClientRect())
    const mushafBox = mushaf.getBoundingClientRect()
    return {
      lines: lines.length,
      ratio: getComputedStyle(sheet).getPropertyValue("--m-line-ratio").trim(),
      pitch: Math.max(...boxes.map((box) => box.height)),
      printed: size * 1.6,
      above: Math.min(...boxes.map((box) => box.top)) - mushafBox.top,
      below: mushafBox.bottom - Math.max(...boxes.map((box) => box.bottom)),
      stageHeight: stage.getBoundingClientRect().height,
    }
  })

  expect(result, "page 4 laid out").not.toBeNull()
  if (!result) return
  expect(result.lines, "printed lines").toBe(15)
  expect(result.ratio, "line ratio").toBe("1.6")
  // Every row keeps the print's pitch: a tall stage does not stretch it.
  expect(Math.abs(result.pitch - result.printed), "row pitch").toBeLessThanOrEqual(1)
  expect(result.printed * result.lines, "grid shorter than the stage").toBeLessThan(
    result.stageHeight,
  )
  // ... and the rows stay centred, with the page's own white above and below.
  expect(Math.abs(result.above - result.below), "page centred vertically").toBeLessThanOrEqual(1)
})

test("refits the page and settled lines when the stage grows", async ({ page }) => {
  // A stage shorter than the printed page is the one the height budget limits.
  await page.setViewportSize({ width: 390, height: 400 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "77"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="77"] .mushaf.ready')

  const mushaf = page.locator('.sheet[data-page="77"] .mushaf')
  const initialSize = await mushaf.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).fontSize),
  )
  await page.setViewportSize({ width: 390, height: 844 })
  await expect
    .poll(() => mushaf.evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize)))
    .toBeGreaterThan(initialSize * 1.1)

  await expect
    .poll(() =>
      mushaf.evaluate((element) => {
        const rootSize = Number.parseFloat(getComputedStyle(element).fontSize)
        const firstLine = element.querySelector<HTMLElement>(".m-ayah")
        if (!firstLine) return false
        const style = getComputedStyle(firstLine)
        const linePadding =
          (Number.parseFloat(style.paddingInlineStart) || 0) +
          (Number.parseFloat(style.paddingInlineEnd) || 0)
        const availableEm = (element.clientWidth - linePadding) / rootSize
        return [...element.querySelectorAll<HTMLElement>(".m-ayah")].every((line) => {
          const naturalEm = Number.parseFloat(line.dataset.natEm ?? "")
          if (!(naturalEm > 0)) return false
          const expected = naturalEm > availableEm ? (availableEm / naturalEm) * 0.995 : 1
          const actual = line.style.fontSize ? Number.parseFloat(line.style.fontSize) / 100 : 1
          return Math.abs(actual - expected) < 0.015
        })
      }),
    )
    .toBe(true)
})

test("keeps mobile glyphs clear of the screen edges", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "554"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="554"] .mushaf.ready')
  // Let the overlay controls idle away so only the mushaf ink is measured.
  await page.waitForTimeout(2800)

  const gaps = await inkEdgeGaps(page, '.sheet[data-page="554"] .mushaf')
  expect(gaps.left, "left glyph clearance").toBeGreaterThanOrEqual(2)
  expect(gaps.right, "right glyph clearance").toBeGreaterThanOrEqual(2)

  const starts = await page.locator('.sheet[data-page="554"]').evaluate((sheet) => {
    const stage = document.querySelector<HTMLElement>(".page-stage")
    if (!stage) return []
    const stageLeft = stage.getBoundingClientRect().left
    return [...sheet.querySelectorAll<HTMLElement>(".m-ayah")]
      .map((line) => line.querySelector<HTMLElement>(".m-word"))
      .filter((word): word is HTMLElement => word !== null)
      .map((word) => word.getBoundingClientRect().right - stageLeft)
  })
  expect(starts.length, "ayah lines measured").toBeGreaterThan(0)
  expect(Math.max(...starts) - Math.min(...starts), "right-edge alignment").toBeLessThanOrEqual(1)
})

test("aligns page 554 line starts on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "554"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="554"] .mushaf.ready')
  // Let the overlay controls idle away before measuring line geometry.
  await page.waitForTimeout(2800)

  const result = await page.locator('.sheet[data-page="554"]').evaluate((sheet) => {
    const stage = document.querySelector<HTMLElement>(".page-stage")
    if (!stage) return null
    const stageLeft = stage.getBoundingClientRect().left
    const stageRight = stage.getBoundingClientRect().right
    const lines = [...sheet.querySelectorAll<HTMLElement>(".m-ayah")]
    const edges: Array<{ textStartRight: number; textEndLeft: number; width: number }> = []
    for (const line of lines) {
      const words = [...line.querySelectorAll<HTMLElement>(".m-word")]
      if (words.length === 0) continue
      const first = words[0]!
      const last = words[words.length - 1]!
      edges.push({
        textStartRight: +first.getBoundingClientRect().right.toFixed(1) - stageLeft,
        textEndLeft: +last.getBoundingClientRect().left.toFixed(1) - stageLeft,
        width: +(first.getBoundingClientRect().right - last.getBoundingClientRect().left).toFixed(
          1,
        ),
      })
    }
    return { stageRight, edges }
  })

  expect(result, "page 554 lines measured").not.toBeNull()
  const edges = result!.edges
  expect(edges.length, "ayah lines measured").toBeGreaterThan(0)

  const startValues = edges.map((e) => e.textStartRight)
  const endValues = edges.map((e) => e.textEndLeft)
  const startSpread = Math.max(...startValues) - Math.min(...startValues)
  const endSpread = Math.max(...endValues) - Math.min(...endValues)
  expect(startSpread, "text-start (right edge) alignment across lines").toBeLessThanOrEqual(1)
  expect(endSpread, "text-end (left edge) alignment across lines").toBeLessThanOrEqual(1)
})

test("paints the first word of Surah 62:10's second line", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "554"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="554"] .mushaf.ready')
  // Let the overlay controls idle away before sampling the word's ink.
  await page.waitForTimeout(2800)

  // The reported spot: the word that begins line 4, i.e. 62:10's next printed
  // line. (62:10 itself starts near the end of line 3.)
  const word = page
    .locator('.sheet[data-page="554"] .m-line.m-ayah')
    .nth(3)
    .locator(".m-word")
    .first()
  await expect(word).toHaveCount(1)
  await expect(word).toHaveAttribute("data-s", "62")
  await expect(word).toHaveAttribute("data-a", "10")
  expect(await inkPixelCount(page, word), "first word ink").toBeGreaterThan(20)

  // A word must occupy the advance its own outline has in the page font. A
  // shorter box means the browser shaped a different glyph for the codepoint,
  // which leaves the printed line short at its start.
  const advance = await word.evaluate((node) => {
    const style = getComputedStyle(node)
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas context unavailable")
    ctx.font = `${style.fontSize} ${style.fontFamily}`
    return {
      layout: +node.getBoundingClientRect().width.toFixed(2),
      expected: +ctx.measureText(node.textContent ?? "").width.toFixed(2),
    }
  })
  expect(
    Math.abs(advance.layout - advance.expected),
    `word advance (${advance.layout} vs ${advance.expected})`,
  ).toBeLessThanOrEqual(1)
})

/**
 * Whole-word glyphs whose outline contains a degenerate short contour paint
 * nothing unless the build repairs them. Painting every glyph of all 604 page
 * fonts found exactly three: 68:47 on page 566, 40:49 on page 472 and one word
 * on page 302. All three failed in Chromium and WebKit alike, so this guard
 * runs on whatever engine Playwright uses.
 */
for (const pageNumber of [302, 472, 566]) {
  test(`paints every word on page ${pageNumber}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.addInitScript(
      (target) => localStorage.setItem("qm.page", target),
      String(pageNumber),
    )
    await page.goto("/", { waitUntil: "domcontentloaded" })
    await page.waitForSelector(`.sheet[data-page="${pageNumber}"] .mushaf.ready`)
    // Let the overlay controls idle away before sampling the word ink.
    await page.waitForTimeout(2800)

    // Each word is one glyph with a non-zero advance, so painting it alone in
    // the page font and counting the pixels it leaves catches a blank glyph
    // that still measures normally.
    const inkless = await page
      .locator(`.sheet[data-page="${pageNumber}"] .m-word`)
      .evaluateAll((nodes) => {
        const canvas = document.createElement("canvas")
        canvas.width = 260
        canvas.height = 100
        const ctx = canvas.getContext("2d", { willReadFrequently: true })
        if (!ctx) throw new Error("Canvas context unavailable")
        const blank: string[] = []
        for (const node of nodes) {
          const glyph = node.textContent ?? ""
          ctx.clearRect(0, 0, canvas.width, canvas.height)
          ctx.font = `40px ${getComputedStyle(node as HTMLElement).fontFamily}`
          ctx.fillStyle = "#000"
          ctx.textBaseline = "alphabetic"
          ctx.fillText(glyph, 10, 76)
          const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height)
          let ink = 0
          for (let at = 3; at < data.length; at += 4) if ((data[at] ?? 0) > 64) ink++
          if (ink === 0) blank.push(glyph)
        }
        return blank
      })
    expect(inkless, `word glyphs painted blank on page ${pageNumber}`).toEqual([])
  })
}

test("colors a pending word with the theme accent", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "566"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="566"] .mushaf.ready')

  const word = page.locator('.sheet[data-page="566"] .m-word[data-s="68"][data-a="48"]').nth(5)
  await expect(word).toHaveCount(1)
  await word.click()
  await expect(word).toHaveClass(/m-pending/)
  const colors = await word.evaluate((node) => {
    const sample = document.createElement("span")
    sample.style.color = "var(--accent)"
    document.body.append(sample)
    const accent = getComputedStyle(sample).color
    sample.remove()
    return { selected: getComputedStyle(node).color, accent }
  })
  expect(colors.selected).toBe(colors.accent)
})

test("keeps the folio visible on a height-bound page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 600 })
  await page.addInitScript(() => localStorage.setItem("qm.page", "77"))
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="77"] .mushaf.ready')

  const result = await page.evaluate(() => {
    const sheet = document.querySelector<HTMLElement>('.sheet[data-page="77"]')
    const stage = document.querySelector<HTMLElement>(".page-stage")
    const folio = sheet?.querySelector<HTMLElement>(".folio")
    const mushaf = sheet?.querySelector<HTMLElement>(".mushaf")
    if (!sheet || !stage || !folio || !mushaf) return null
    const stageBox = stage.getBoundingClientRect()
    const folioBox = folio.getBoundingClientRect()
    const words = [...mushaf.querySelectorAll<HTMLElement>(".m-word")]
    return {
      folioOverhang: +(folioBox.bottom - stageBox.bottom).toFixed(1),
      sheetOverhang: sheet.scrollHeight - stage.clientHeight,
      clipped: words.filter((word) => {
        const box = word.getBoundingClientRect()
        return box.top < stageBox.top - 1 || box.bottom > stageBox.bottom + 1
      }).length,
    }
  })

  expect(result).not.toBeNull()
  expect(result?.folioOverhang, "folio below the stage").toBeLessThanOrEqual(1)
  expect(result?.sheetOverhang, "sheet taller than the stage").toBeLessThanOrEqual(1)
  expect(result?.clipped, "clipped words").toBe(0)
})

/** Open page 554 with a reader typography setting already stored. */
async function openWithTypography(
  page: Page,
  typography: { lineRatio: number | null; wordGapEm: number; align: "justify" | "center" },
): Promise<void> {
  await page.addInitScript((value) => {
    localStorage.setItem("qm.page", "554")
    localStorage.setItem("qm.typography", JSON.stringify(value))
  }, typography)
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="554"] .mushaf.ready')
  // Let the overlay controls idle away so only the mushaf ink is measured.
  await page.waitForTimeout(2800)
}

test("keeps a widened grid inside the stage", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openWithTypography(page, { lineRatio: 1.9, wordGapEm: 0.5, align: "justify" })

  const result = await page.locator('.sheet[data-page="554"]').evaluate((sheet) => {
    const stage = document.querySelector<HTMLElement>(".page-stage")
    if (!stage) return null
    const stageBox = stage.getBoundingClientRect()
    const sheetBox = sheet.getBoundingClientRect()
    const mushafBox = sheet.querySelector<HTMLElement>(".mushaf")?.getBoundingClientRect()
    const folio = sheet.querySelector<HTMLElement>(".folio")
    const words = [...sheet.querySelectorAll<HTMLElement>(".m-word")]
    return {
      lines: sheet.querySelectorAll(".m-line").length,
      ratio: getComputedStyle(sheet).getPropertyValue("--m-line-ratio").trim(),
      gap: getComputedStyle(sheet).getPropertyValue("--m-word-gap").trim(),
      stageWidth: +stageBox.width.toFixed(1),
      mushafWidth: +(mushafBox?.width ?? 0).toFixed(1),
      sheetOverhang: +(sheetBox.bottom - stageBox.bottom).toFixed(1),
      folioOverhang: +((folio?.getBoundingClientRect().bottom ?? 0) - stageBox.bottom).toFixed(1),
      horizontallyClipped: words.filter((word) => {
        const box = word.getBoundingClientRect()
        return box.left < stageBox.left - 1 || box.right > stageBox.right + 1
      }).length,
    }
  })

  expect(result, "widened sheet measured").not.toBeNull()
  expect(result?.lines, "printed lines").toBe(15)
  expect(result?.ratio).toBe("1.9")
  expect(result?.gap).toBe("0.5em")
  expect(result?.sheetOverhang, "sheet below the stage").toBeLessThanOrEqual(1)
  expect(result?.folioOverhang, "folio below the stage").toBeLessThanOrEqual(1)
  expect(result?.horizontallyClipped, "words past the stage sides").toBe(0)
})

test("opens the reader's word gap between printed words", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await openWithTypography(page, { lineRatio: null, wordGapEm: 0.4, align: "justify" })

  const result = await page.locator('.sheet[data-page="554"]').evaluate((sheet) => {
    const line = [...sheet.querySelectorAll<HTMLElement>(".m-ayah")].find(
      (candidate) => candidate.querySelectorAll(".m-word").length > 1,
    )
    if (!line) return null
    const words = [...line.querySelectorAll<HTMLElement>(".m-word")]
    const boxes = words.map((word) => word.getBoundingClientRect())
    const gaps: number[] = []
    for (let index = 1; index < boxes.length; index++) {
      const previous = boxes[index - 1]!
      const current = boxes[index]!
      gaps.push(
        +Math.max(
          0,
          Math.max(previous.left, current.left) - Math.min(previous.right, current.right),
        ).toFixed(2),
      )
    }
    return {
      expected: +(0.4 * Number.parseFloat(getComputedStyle(line).fontSize)).toFixed(2),
      gaps,
    }
  })

  expect(result, "gapped line measured").not.toBeNull()
  expect(result!.gaps.length, "gaps between words").toBeGreaterThan(1)
  for (const gap of result!.gaps) {
    expect(
      gap,
      `gap (${gap}px) at least the reader's ${result!.expected}px`,
    ).toBeGreaterThanOrEqual(result!.expected - 0.5)
  }
})

test("centres every line when the reader asks for centre alignment", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 })
  await openWithTypography(page, { lineRatio: null, wordGapEm: 0, align: "center" })

  const insets = await page.locator('.sheet[data-page="554"]').evaluate((sheet) => {
    return [...sheet.querySelectorAll<HTMLElement>(".m-ayah")].map((line) => {
      const boxes = [...line.querySelectorAll<HTMLElement>(".m-word")].map((word) =>
        word.getBoundingClientRect(),
      )
      if (boxes.length === 0) return null
      const style = getComputedStyle(line)
      const box = line.getBoundingClientRect()
      const left = box.left + (Number.parseFloat(style.paddingLeft) || 0)
      const right = box.right - (Number.parseFloat(style.paddingRight) || 0)
      // The sheet is RTL, so compare the outermost edges rather than the
      // first and last boxes in DOM order.
      return {
        start: +(Math.min(...boxes.map((word) => word.left)) - left).toFixed(1),
        end: +(right - Math.max(...boxes.map((word) => word.right))).toFixed(1),
      }
    })
  })

  const measured = insets.filter((inset): inset is { start: number; end: number } => inset !== null)
  expect(measured.length, "centred lines measured").toBeGreaterThan(0)
  for (const inset of measured) {
    expect(
      Math.abs(inset.start - inset.end),
      `line centred (${inset.start}px vs ${inset.end}px)`,
    ).toBeLessThanOrEqual(1)
  }
})

test("keeps the opening folios centred with a reader word gap", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    localStorage.setItem("qm.page", "1")
    localStorage.setItem(
      "qm.typography",
      JSON.stringify({ lineRatio: null, wordGapEm: 0.5, align: "justify" }),
    )
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await page.waitForTimeout(2800)

  const lines = await page.locator('.sheet[data-page="1"]').evaluate((sheet) => {
    return [...sheet.querySelectorAll<HTMLElement>(".m-line.m-ayah")].map((line) => {
      const boxes = [...line.querySelectorAll<HTMLElement>(".m-word")].map((word) =>
        word.getBoundingClientRect(),
      )
      if (boxes.length === 0) return null
      const style = getComputedStyle(line)
      const box = line.getBoundingClientRect()
      const left = box.left + (Number.parseFloat(style.paddingLeft) || 0)
      const right = box.right - (Number.parseFloat(style.paddingRight) || 0)
      return {
        short: line.classList.contains("m-short"),
        start: Math.min(...boxes.map((word) => word.left)) - left,
        end: right - Math.max(...boxes.map((word) => word.right)),
      }
    })
  })

  const measured = lines.filter(
    (line): line is { short: boolean; start: number; end: number } => line !== null,
  )
  expect(measured.length, "opening lines measured").toBeGreaterThan(0)
  for (const line of measured) {
    expect(line.short, "opening line keeps its printed centring").toBe(true)
    expect(Math.abs(line.start - line.end), "opening line centred").toBeLessThanOrEqual(1)
  }
})

test("applies a stored typography setting uniformly to every line", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => {
    localStorage.setItem("qm.page", "554")
    localStorage.setItem(
      "qm.typography",
      JSON.stringify({ lineRatio: 1.8, wordGapEm: 0.4, align: "center" }),
    )
  })
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="554"] .mushaf.ready')

  const applied = await page.locator('.sheet[data-page="554"]').evaluate((sheet) => {
    const style = getComputedStyle(sheet)
    const mushaf = sheet.querySelector<HTMLElement>(".mushaf")
    if (!mushaf) return null
    const heights = [...sheet.querySelectorAll<HTMLElement>(".m-line")].map(
      (line) => line.getBoundingClientRect().height,
    )
    return {
      ratio: style.getPropertyValue("--m-line-ratio").trim(),
      gap: style.getPropertyValue("--m-word-gap").trim(),
      justify: style.getPropertyValue("--m-line-justify").trim(),
      baseSize: Number.parseFloat(getComputedStyle(mushaf).fontSize),
      minHeight: Math.min(...heights),
      maxHeight: Math.max(...heights),
    }
  })
  expect(applied).not.toBeNull()
  expect(applied).toMatchObject({ ratio: "1.8", gap: "0.4em", justify: "center" })
  // Every line box follows the stored ratio, including lines shrunk to fit.
  expect(applied!.maxHeight - applied!.minHeight, "uniform line boxes").toBeLessThanOrEqual(1)
  expect(
    Math.abs(applied!.minHeight - applied!.baseSize * 1.8),
    "line box at the chosen ratio",
  ).toBeLessThanOrEqual(1)
})
