import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"
import { describe, expect, it } from "vitest"

import { drawMark, encodePng } from "../../scripts/lib/mark-image.ts"

/** The icons are drawn at 128 so a pixel is a whole 4-unit square of the mark. */
const SIZE = 128

const fullBleed = readFileSync(new URL("../../public/icons/icon.svg", import.meta.url), "utf8")
const rounded = readFileSync(new URL("../../public/icons/favicon.svg", import.meta.url), "utf8")

/** An older drawing of the mark: a filled leaf, a stroked group and a curve. */
const olderMark = `<svg viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0f6b4f"/>
  <path d="M96 128h320v256H96z" fill="#fffdf7"/>
  <g stroke="#0f6b4f" stroke-width="32">
    <path d="M256 160v224"/>
  </g>
  <path d="M160 400c32-16 160-16 192 0" fill="none" stroke="#e8c979" stroke-width="24"/>
</svg>`

const TILE = [15, 107, 79, 255]
const ARCH = [255, 253, 247, 255]
const LAMP = [232, 201, 121, 255]
const CLEAR = [0, 0, 0, 0]

/** The red, green, blue and alpha of one pixel of a drawn mark. */
function pixelAt(pixels: Buffer, x: number, y: number): number[] {
  const at = (y * SIZE + x) * 4
  return [pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0, pixels[at + 3] ?? 0]
}

describe("the mark's rasteriser", () => {
  it("paints the tile, the arch and the lamp of the full-bleed mark", () => {
    const pixels = drawMark(fullBleed, SIZE)
    expect(pixelAt(pixels, 2, 2)).toEqual(TILE)
    expect(pixelAt(pixels, 63, 10)).toEqual(TILE)
    expect(pixelAt(pixels, 63, 24)).toEqual(ARCH)
    expect(pixelAt(pixels, 62, 68)).toEqual(LAMP)
  })

  it("keeps the tile's colour where the corner rounds it away", () => {
    // The rounded corner crosses this pixel, so part of it is tile and part clear.
    const pixels = drawMark(rounded, SIZE)
    const pixel = pixelAt(pixels, 8, 8)
    const alpha = pixel[3] ?? 0
    expect(pixel.slice(0, 3)).toEqual([15, 107, 79])
    expect(alpha).toBeGreaterThan(0)
    expect(alpha).toBeLessThan(255)
  })

  it("clears the corners the rounded mark cuts away", () => {
    const pixels = drawMark(rounded, SIZE)
    expect(pixelAt(pixels, 0, 0)).toEqual(CLEAR)
    expect(pixelAt(pixels, SIZE - 1, 0)).toEqual(CLEAR)
    expect(pixelAt(pixels, 63, 10)).toEqual(TILE)
    expect(pixelAt(pixels, 62, 68)).toEqual(LAMP)
  })

  it("draws a filled path, a group's stroke and a cubic curve", () => {
    const pixels = drawMark(olderMark, SIZE)
    expect(pixelAt(pixels, 2, 2)).toEqual(TILE)
    // The filled leaf.
    expect(pixelAt(pixels, 40, 40)).toEqual(ARCH)
    // The line inside the stroked group, in the group's paint.
    expect(pixelAt(pixels, 63, 40)).toEqual(TILE)
    // Halfway along the cubic: (256, 388) of the mark.
    expect(pixelAt(pixels, 64, 97)).toEqual(LAMP)
  })

  it("encodes the pixels as a PNG a platform can read", () => {
    const png = encodePng(drawMark(fullBleed, 16), 16)
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    expect(png.subarray(12, 16).toString("latin1")).toBe("IHDR")
    expect(png.readUInt32BE(16)).toBe(16)
    expect(png.readUInt32BE(20)).toBe(16)
    expect(png.subarray(37, 41).toString("latin1")).toBe("IDAT")
    const rows = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)))
    expect(rows.length).toBe(16 * (16 * 4 + 1))
    expect(png.subarray(png.length - 8, png.length - 4).toString("latin1")).toBe("IEND")
  })
})
