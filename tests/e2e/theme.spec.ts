import { expect, test } from "@playwright/test"
import { revealControls } from "./helpers"

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" })

test("cycles the reader theme from the main toolbar", async ({ page }) => {
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await page.waitForSelector('.sheet[data-page="1"] .mushaf.ready')

  const themeButton = page.getByRole("button", { name: "Change theme" })
  await revealControls(page)
  await expect(themeButton).toBeVisible()

  const root = page.locator("div.bg-page").first()
  const before = await root.evaluate((element) => getComputedStyle(element).backgroundColor)

  await themeButton.click()
  await expect
    .poll(() => root.evaluate((element) => getComputedStyle(element).backgroundColor))
    .not.toBe(before)

  await revealControls(page)
  await expect(themeButton).toBeVisible()
})
