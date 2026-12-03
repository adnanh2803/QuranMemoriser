import type { Locator, Page } from "@playwright/test"

/** The reader's controls idle out; moving over the reserved toolbar brings them back. */
export async function revealControls(page: Page): Promise<void> {
  await page.mouse.move(20, 20)
  await page.mouse.move(12, 12)
}

/** Painted-glyph clearance from the stage edges, in CSS pixels. */
export async function inkEdgeGaps(
  page: Page,
  selector: string,
): Promise<{ left: number; right: number }> {
  const shot = await page.locator(".page-stage").screenshot()
  return page.evaluate(
    async ({ data, selector }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement("canvas")
      canvas.width = image.width
      canvas.height = image.height
      const ctx = canvas.getContext("2d")
      if (!ctx) throw new Error("Canvas context unavailable")
      ctx.drawImage(image, 0, 0)
      const { data: px } = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const luminance = (x: number, y: number): number => {
        const i = (y * canvas.width + x) * 4
        return ((px[i] ?? 0) + (px[i + 1] ?? 0) + (px[i + 2] ?? 0)) / 3
      }
      const background = luminance(2, 2)
      const stage = document.querySelector<HTMLElement>(".page-stage")
      const region = document.querySelector<HTMLElement>(selector)
      if (!stage || !region) throw new Error("Stage or region was not laid out")
      const stageLeft = stage.getBoundingClientRect().left
      const rect = region.getBoundingClientRect()
      const from = Math.max(0, Math.round(rect.left - stageLeft))
      const to = Math.min(canvas.width, Math.round(rect.right - stageLeft))
      let minX = canvas.width
      let maxX = -1
      for (let y = 0; y < canvas.height; y++) {
        for (let x = from; x < to; x++) {
          if (luminance(x, y) >= background - 45) continue
          minX = Math.min(minX, x)
          maxX = Math.max(maxX, x)
        }
      }
      return { left: minX, right: canvas.width - 1 - maxX }
    },
    { data: shot.toString("base64"), selector },
  )
}

/** Dark pixels inside one element, to catch a glyph that painted blank. */
export async function inkPixelCount(page: Page, locator: Locator): Promise<number> {
  const shot = await locator.screenshot()
  return page.evaluate(async (data) => {
    const image = new Image()
    image.src = `data:image/png;base64,${data}`
    await image.decode()
    const canvas = document.createElement("canvas")
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas context unavailable")
    ctx.drawImage(image, 0, 0)
    const { data: px } = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const luminance = (x: number, y: number): number => {
      const at = (y * canvas.width + x) * 4
      return ((px[at] ?? 0) + (px[at + 1] ?? 0) + (px[at + 2] ?? 0)) / 3
    }
    const background = luminance(1, 1)
    let count = 0
    for (let i = 0; i < px.length; i += 4) {
      const light = ((px[i] ?? 0) + (px[i + 1] ?? 0) + (px[i + 2] ?? 0)) / 3
      if (light < background - 45) count++
    }
    return count
  }, shot.toString("base64"))
}
