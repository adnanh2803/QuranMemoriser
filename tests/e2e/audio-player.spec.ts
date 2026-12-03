import { expect, type Page, test } from "@playwright/test"
import { revealControls } from "./helpers"

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" })

/**
 * A minute of silence as an 8 kHz 8-bit mono WAV. Long enough that no track
 * ends on its own while a test is asserting, short enough to build in memory.
 */
function silentWav(seconds = 60): Buffer {
  const samples = 8000 * seconds
  const header = Buffer.alloc(44)
  header.write("RIFF", 0)
  header.writeUInt32LE(36 + samples, 4)
  header.write("WAVE", 8)
  header.write("fmt ", 12)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(8000, 24)
  header.writeUInt32LE(8000, 28)
  header.writeUInt16LE(1, 32)
  header.writeUInt16LE(8, 34)
  header.write("data", 36)
  header.writeUInt32LE(samples, 40)
  return Buffer.concat([header, Buffer.alloc(samples, 128)])
}

const WAV = silentWav()

const dock = (page: Page) => page.getByRole("region", { name: "Recitation player" })

/** Open the download dialog and drill into the default reciter's detail view. */
async function openDownloadDetail(page: Page) {
  await revealControls(page)
  await page.getByRole("button", { name: "Show controls" }).click()
  await page.getByRole("button", { name: "Open download recitations" }).click()
  const dialog = page.getByRole("dialog", { name: "Download recitations" })
  await expect(dialog).toBeVisible()
  await dialog.locator('[data-reciter="alafasy"]').click()
  await expect(dialog.getByRole("heading", { name: "Mishary Alafasy" })).toBeVisible()
  return dialog
}

/** Serve every recitation file locally; no service worker is involved. */
test.beforeEach(async ({ page }) => {
  await page.route("**/everyayah.com/data/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "audio/wav",
      headers: { "access-control-allow-origin": "*" },
      body: WAV,
    }),
  )
  await page.goto("/", { waitUntil: "domcontentloaded" })
})

test("plays the selected verses from the banner", async ({ page }) => {
  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  await expect(page.getByRole("status")).toContainText("1:1 selected")

  await page.getByRole("button", { name: "Play selected verses" }).click()
  await expect(dock(page)).toBeVisible()
  await expect(dock(page).locator("[data-track-heading]")).toContainText("Al-Fatihah")
  await expect(dock(page).locator("[data-track-details]")).toContainText("Ayah 1")
  await expect(dock(page).locator("[data-track-details]")).toContainText("Mishary Alafasy")
  await expect(dock(page).locator("[data-track-details]")).toContainText("Selection · 1:1")
  await expect(dock(page)).toContainText("1 / 1")
  await expect(page.getByRole("button", { name: "Play selected verses" })).toHaveCount(0)

  await page.getByRole("button", { name: "Stop recitation" }).click()
  await expect(dock(page)).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Play selected verses" })).toBeVisible()
})

test("auto-hides the player during playback and can reopen it", async ({ page }) => {
  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  await page.getByRole("button", { name: "Play selected verses" }).click()

  const player = dock(page)
  await expect(player).toBeVisible()
  const heading = await player.locator("[data-track-heading]").boundingBox()
  const count = await player.locator("[data-track-count]").boundingBox()
  expect(heading).not.toBeNull()
  expect(count).not.toBeNull()
  if (!heading || !count) throw new Error("Track heading was not laid out")
  expect(count.x + count.width).toBeCloseTo(heading.x + heading.width, 0)
  await expect(player.getByRole("button", { name: "Expand player details" })).toBeVisible()
  await expect(player.getByRole("button", { name: "Hide recitation player" })).toBeVisible()

  const reopen = page.getByRole("button", { name: "Show recitation player" })
  await expect(reopen).toBeVisible({ timeout: 10000 })
  await expect(reopen.locator(".player-wave")).toHaveAttribute("width", "22")
  await expect(reopen.locator(".player-wave")).toHaveAttribute("height", "22")
  await expect(reopen.locator(".player-wave")).toHaveClass(/player-wave-playing/)
  await expect(reopen.locator(".player-wave__bar")).toHaveCount(5)
  await expect(reopen).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await expect(reopen).toHaveCSS("border-top-width", "0px")
  await expect(player).toHaveCount(0)

  await reopen.click()
  await expect(player).toBeVisible()
  await expect(page.getByRole("button", { name: "Show recitation player" })).toHaveCount(0)
})

test("keeps playback compact and follows the current ayah when enabled", async ({ page }) => {
  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  await page.getByRole("button", { name: "Play selected verses" }).click()

  const player = dock(page)
  await expect(player).toHaveAttribute("data-player-mode", "compact")
  const bounds = await player.boundingBox()
  expect(bounds).not.toBeNull()
  if (!bounds) throw new Error("Compact player was not laid out")
  expect(bounds.height).toBeLessThan(150)

  const follow = player.getByRole("button", { name: "Follow recitation" })
  await expect(follow).toHaveAttribute("aria-pressed", "false")
  await page.keyboard.press("ArrowLeft")
  await page.waitForSelector('.sheet[data-page="2"] .mushaf.ready')
  await page.getByRole("button", { name: "Show recitation player" }).click({ timeout: 10000 })
  await follow.click()
  await expect(follow).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator('.sheet[data-page="2"]')).toHaveCount(0)
  await expect(page.locator('.sheet[data-page="1"] .mushaf.ready')).toBeVisible()
  await expect(
    page.locator('.sheet[data-page="1"] .m-word.m-playing[data-s="1"][data-a="1"]').first(),
  ).toBeVisible()

  await player.getByRole("button", { name: "Expand player details" }).click()
  await expect(player).toHaveAttribute("data-player-mode", "expanded")
  const speed = player.getByLabel("Playback speed")
  await speed.selectOption("1.1")
  await expect(speed).toHaveValue("1.1")
  const repeat = player.getByRole("button", { name: "Repeat mode: Off" })
  const speedBounds = await speed.boundingBox()
  const reciterBounds = await player.getByLabel("Reciter").boundingBox()
  const repeatBounds = await repeat.boundingBox()
  expect(speedBounds).not.toBeNull()
  expect(reciterBounds).not.toBeNull()
  expect(repeatBounds).not.toBeNull()
  if (!speedBounds || !reciterBounds || !repeatBounds) {
    throw new Error("Player controls were not laid out")
  }
  expect(reciterBounds.width).toBeGreaterThan(speedBounds.width)
  expect(speedBounds.y + speedBounds.height).toBeCloseTo(
    repeatBounds.y + repeatBounds.height,
    0,
  )
  await repeat.click()
  await expect(player.getByRole("button", { name: "Repeat mode: This ayah" })).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await player.getByRole("button", { name: "Repeat mode: This ayah" }).click()
  await expect(player.getByRole("button", { name: "Repeat mode: Selection" })).toBeVisible()
  await player.getByRole("button", { name: "Repeat mode: Selection" }).click()
  await expect(player.getByRole("button", { name: "Repeat mode: Off" })).toHaveAttribute(
    "aria-pressed",
    "false",
  )
  await expect(player.getByLabel("Reciter")).toBeVisible()
  await player.getByRole("button", { name: "Collapse player details" }).click()
  await expect(player).toHaveAttribute("data-player-mode", "compact")
})

test("stops selection playback when the selection changes", async ({ page }) => {
  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  await page.getByRole("button", { name: "Play selected verses" }).click()
  await expect(dock(page)).toContainText("1 / 1")

  // Reselecting while the player is open stops playback instead of repeating
  // or auto-playing the new selection; the selection dock returns so it can
  // be played again.
  await page.locator('.m-word[data-s="1"][data-a="2"].m-end').click()
  await expect(dock(page)).toHaveCount(0)
  await expect(page.getByRole("status")).toContainText("2 verses selected")
  await expect(page.getByRole("button", { name: "Play selected verses" })).toBeVisible()
})

test("plays only the selected words of a verse", async ({ page }) => {
  // Words 2 and 3 of 1:1 — a partial run, so playback is clipped by timings.
  await page.locator('.m-word[data-s="1"][data-a="1"]').nth(1).click()
  await page.locator('.m-word[data-s="1"][data-a="1"]').nth(2).click()
  await expect(page.getByRole("status")).toContainText("2 words selected")

  await page.getByRole("button", { name: "Play selected words" }).click()
  await expect(dock(page)).toBeVisible()
  await expect(dock(page).locator("[data-track-heading]")).toContainText("Al-Fatihah")
  await expect(dock(page).locator("[data-track-details]")).toContainText("Ayah 1")
  await expect(dock(page).locator("[data-track-details]")).toContainText("Selection · 2 words")
  await expect(dock(page)).toContainText("1 / 1")
  await dock(page).getByRole("button", { name: "Expand player details" }).click()
  await expect(dock(page)).toContainText("Word-level playback ready")
})

test("downloads surahs for the chosen reciter", async ({ page }) => {
  const dialog = await openDownloadDetail(page)
  await dialog.locator('[data-surah="1"] input').check()
  await dialog.locator('[data-surah="112"] input').check()
  await expect(dialog.getByText("2 surahs", { exact: true })).toBeVisible()

  await dialog.getByRole("button", { name: "Download selected" }).click()
  await expect(dialog.getByText("Selected surahs are saved for offline playback.")).toBeVisible({
    timeout: 20000,
  })
  await expect(dialog.getByText("2 surahs saved")).toBeVisible()
  await expect(dialog.getByText("7 of 7 ayahs")).toBeVisible()
  await expect(dialog.getByText("4 of 4 ayahs")).toBeVisible()

  await dialog.getByRole("button", { name: "Remove Al-Fatihah for Mishary Alafasy" }).click()
  await expect(dialog.getByText("1 surah saved")).toBeVisible()
  await expect(dialog.getByText("7 of 7 ayahs")).toHaveCount(0)
})

test("plays a downloaded ayah with the network cut off", async ({ page }) => {
  const dialog = await openDownloadDetail(page)
  await dialog.locator('[data-surah="1"] input').check()
  await dialog.getByRole("button", { name: "Download selected" }).click()
  await expect(dialog.getByText("Selected surahs are saved for offline playback.")).toBeVisible({
    timeout: 20000,
  })
  await dialog.getByRole("button", { name: "Close download recitations" }).click()
  await expect(dialog).toHaveCount(0)

  // The service worker is blocked for this suite, so successful playback here
  // proves the player's Cache API fallback works on a first offline visit.
  await page.unroute("**/everyayah.com/data/**")
  await page.context().setOffline(true)

  await page.locator('.m-word[data-s="1"][data-a="1"].m-end').click()
  await page.getByRole("button", { name: "Play selected verses" }).click()
  await expect(dock(page)).toContainText("Al-Fatihah", { timeout: 20000 })
  await expect(dock(page).getByRole("button", { name: "Pause" })).toBeVisible({ timeout: 20000 })
  await expect(dock(page)).not.toContainText("Not saved offline")
})
