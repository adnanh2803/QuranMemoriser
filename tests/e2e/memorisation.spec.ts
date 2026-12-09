import { expect, type Page, test } from "@playwright/test"
import { revealControls } from "./helpers"

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" })

/** Learn the first ayah through the selection dock's more-actions row. */
async function markFirstAyah(page: Page): Promise<void> {
  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  await expect(page.getByRole("status")).toContainText("1:1 selected")
  await page.getByRole("button", { name: "More selection actions" }).click()
  await page.getByRole("button", { name: "Mark selection as learned" }).click()
}

/** Open Hifz from the reader menu. */
async function openHifz(page: Page) {
  await revealControls(page)
  await page.getByRole("button", { name: "Show controls" }).click()
  await page.getByRole("button", { name: "Open Hifz" }).click()
  const dialog = page.getByRole("dialog", { name: "Hifz" })
  await expect(dialog).toBeVisible()
  return dialog
}

test("rules a learned run on the page and takes it back", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  await markFirstAyah(page)
  await expect(page.locator('.m-word.m-memorised[data-s="1"][data-a="1"]').first()).toBeVisible()
  await expect(page.locator(".m-memorisation-rule").first()).toBeVisible()

  await page.getByRole("button", { name: "More selection actions" }).click()
  const toggle = page.getByRole("button", { name: "Remove from memorisation" })
  await expect(toggle).toHaveAttribute("aria-pressed", "true")
  await toggle.click()
  await expect(page.locator(".m-memorisation-rule")).toHaveCount(0)
})

test("reports learned coverage on the surah, page, juz and hizb rows", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await markFirstAyah(page)

  await revealControls(page)
  await page.getByRole("button", { name: /Open navigation/ }).click()
  const row = page.locator(".nav-item").first()
  await expect(row).toContainText("Al-Fatihah")
  await expect(row.locator("[data-memorisation-percent]")).toBeVisible()
  await expect(row.locator("[data-memorisation-percent]")).not.toHaveText("0%")
  await expect(row.locator("[data-memorisation-percent] svg")).toBeVisible()

  await page.getByRole("tab", { name: "Page" }).click()
  const pageRow = page.locator(".nav-item").first()
  await expect(pageRow).toContainText("Page 1")
  await expect(pageRow.locator("[data-memorisation-percent]")).toBeVisible()
  await expect(pageRow.locator("[data-memorisation-percent]")).not.toHaveText("0%")

  await page.getByRole("tab", { name: "Juz" }).click()
  const juzRow = page.locator(".nav-item").first()
  await expect(juzRow).toContainText("Juz 1")
  await expect(juzRow.locator("[data-memorisation-percent]")).toBeVisible()
  await expect(juzRow.locator("[data-memorisation-percent]")).not.toHaveText("0%")

  await page.getByRole("tab", { name: "Hizb" }).click()
  const hizbRow = page.locator(".nav-item").first()
  await expect(hizbRow).toContainText("Hizb 1")
  await expect(hizbRow.locator("[data-memorisation-percent]")).toBeVisible()
  await expect(hizbRow.locator("[data-memorisation-percent]")).not.toHaveText("0%")
})

test("reviews a learned range: looked at, repeated, hidden, compared", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await markFirstAyah(page)

  const dialog = await openHifz(page)
  await dialog.getByRole("button", { name: "Start review" }).click()
  const bar = page.getByRole("region", { name: "Review practice" })
  await expect(bar).toBeVisible()

  // The range is read first, with the rest of the page blurred.
  await expect(bar.getByRole("status")).toContainText("Read the range")
  await expect(
    bar.getByRole("button", { name: "Done reading, go to the recite step" }),
  ).toBeVisible()
  await expect(page.locator(".mushaf.focus-selection")).toHaveCount(1)
  await expect(page.locator(".m-word.m-veiled")).toHaveCount(0)
  const filterOf = async (ayah: string) =>
    page
      .locator(`.m-word.m-end[data-s="1"][data-a="${ayah}"]`)
      .first()
      .evaluate((word) => getComputedStyle(word).filter)
  expect(await filterOf("1")).toBe("none")
  expect(await filterOf("2")).toContain("blur")

  // Recite it through the plan's repeats; the last one hides the range.
  await bar.getByRole("button", { name: "Done reading, go to the recite step" }).click()
  const count = bar.getByRole("button", { name: "Count one recitation" })
  await expect(count).toContainText("0/3")
  await count.click()
  await expect(count).toContainText("1/3")
  await expect(page.locator(".m-word.m-veiled")).toHaveCount(0)
  await count.click()
  await count.click()
  await expect(page.locator(".m-word.m-veiled").first()).toBeVisible()

  // The range is compared, blurred again, beside the reader's own recitation.
  await bar.getByRole("button", { name: "Skip recording" }).click()
  await expect(page.locator(".m-word.m-veiled")).toHaveCount(0)
  await expect(page.locator(".mushaf.focus-selection")).toHaveCount(1)
  await expect(bar.getByRole("button", { name: "Mark as solid" })).toBeVisible()
  await expect(bar.getByRole("button", { name: "Good" })).toBeVisible()
  await expect(bar.getByRole("button", { name: "Needs work" })).toBeVisible()

  // Stepping back returns to recording, where the range is hidden again.
  await bar.getByRole("button", { name: "Back to recording" }).click()
  await expect(page.locator(".m-word.m-veiled").first()).toBeVisible()
  await bar.getByRole("button", { name: "Skip recording" }).click()
  await expect(bar.getByRole("button", { name: "Mark as solid" })).toBeVisible()
})

test("keeps learned runs after a reload", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await markFirstAyah(page)
  await expect(page.locator(".m-memorisation-rule").first()).toBeVisible()

  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await expect(page.locator(".m-memorisation-rule").first()).toBeVisible()
})

test("starts a review from Hifz", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await markFirstAyah(page)

  const dialog = await openHifz(page)
  await dialog.getByRole("button", { name: "Start review" }).click()

  const bar = page.getByRole("region", { name: "Review practice" })
  await expect(bar).toBeVisible()
  await expect(bar.getByRole("status")).toContainText("Read the range")
  await expect(
    bar.getByRole("button", { name: "Done reading, go to the recite step" }),
  ).toBeVisible()
  await expect(page.locator(".mushaf.focus-selection")).toHaveCount(1)
})

test("moves the review bar, and folds it out of the way", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await markFirstAyah(page)

  const dialog = await openHifz(page)
  await dialog.getByRole("button", { name: "Start review" }).click()
  const bar = page.getByRole("region", { name: "Review practice" })
  await expect(bar).toBeVisible()

  const from = await bar.boundingBox()
  const grip = await bar.getByRole("button", { name: "Move review bar" }).boundingBox()
  if (!from || !grip) throw new Error("the review bar is not drawn")
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2)
  await page.mouse.down()
  await page.mouse.move(grip.x + grip.width / 2, grip.y - 180, { steps: 8 })
  await page.mouse.up()
  const moved = await bar.boundingBox()
  expect(moved?.y ?? from.y).toBeLessThan(from.y - 100)

  await bar.getByRole("button", { name: "Fold the review bar away" }).click()
  const pill = page.getByRole("button", { name: "Show the review bar" })
  await expect(pill).toBeVisible()
  await expect(bar).toHaveCount(0)
  await pill.click()
  await expect(bar).toBeVisible()
})

test("hides the learned marks from the reader menu and remembers it", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await markFirstAyah(page)
  await expect(page.locator(".m-memorisation-rule").first()).toBeVisible()

  await revealControls(page)
  await page.getByRole("button", { name: "Show controls" }).click()
  const toggle = page.getByRole("switch", { name: /Show learned marks/ })
  await expect(toggle).toHaveAttribute("aria-checked", "true")
  await toggle.click()
  await expect(toggle).toHaveAttribute("aria-checked", "false")
  await page.getByRole("button", { name: "Close menu" }).click()
  await expect(page.locator(".m-memorisation-rule")).toHaveCount(0)

  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')
  await expect(page.locator(".m-memorisation-rule")).toHaveCount(0)

  await revealControls(page)
  await page.getByRole("button", { name: "Show controls" }).click()
  await page.getByRole("switch", { name: /Show learned marks/ }).click()
  await page.getByRole("button", { name: "Close menu" }).click()
  await expect(page.locator(".m-memorisation-rule").first()).toBeVisible()
})

test("keeps a word the reader struggles with and checks it", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  // Two taps on one word select it alone, the way the dock's gesture works.
  const word = page.locator('.m-word[data-s="1"][data-a="1"]').first()
  await word.click()
  await word.click()
  await expect(page.getByRole("status")).toContainText("1 word selected")
  await page.getByRole("button", { name: "More selection actions" }).click()
  await page.getByRole("button", { name: "Mark as a word you struggle with" }).click()
  await expect(page.locator(".m-struggle-rule").first()).toBeVisible()

  const dialog = await openHifz(page)
  await expect(dialog).toContainText("word 1")
  const check = dialog.getByRole("button", { name: "Check the words you struggle with" })
  await expect(check).toBeVisible()
  await check.click()

  const bar = page.getByRole("region", { name: "Review practice" })
  await expect(bar).toBeVisible()
  await expect(bar.getByRole("status")).toContainText("Read the range")
})
