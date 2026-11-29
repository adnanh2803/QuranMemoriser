import type { Page } from "@playwright/test"

/** The reader's overlay controls idle out; moving to the top brings them back. */
export async function revealControls(page: Page): Promise<void> {
  await page.mouse.move(20, 20)
  await page.mouse.move(12, 12)
}
