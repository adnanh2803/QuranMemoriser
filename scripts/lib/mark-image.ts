/**
 * Draws one of the app's icon SVGs into PNG pixels.
 *
 * The marks are written in a small part of SVG: an opaque `rect` (the tile,
 * often with rounded corners), a `circle` (the lamp), a `path` that is either
 * stroked (lines, circular arcs and cubic curves, with round caps) or filled by
 * the even-odd rule (a leaf, a medallion), and a `g` group whose paint falls
 * through to the paths it encloses. That is all this renderer reads, which keeps
 * the icon pipeline free of an image dependency; a mark that needs more than this
 * fails with the command it used, rather than drawing something wrong. Opacity
 * is not blended: a shape is painted or it is not.
 *
 * Each pixel is sampled 4x4, so an edge is smoothed without any antialiasing
 * code, and the PNG is encoded here and deflated with `node:zlib`.
 */
import { deflateSync } from "node:zlib"

/** The square every mark is drawn in: the icons' viewBox. */
const VIEW_BOX = 512

/** Samples per pixel edge: 16 samples a pixel, enough for a quiet edge. */
const SAMPLES = 4

type Point = { x: number; y: number }
type Color = { r: number; g: number; b: number }

/** One painted form, tested in the mark's own 512-unit coordinates. */
interface Shape {
  color: Color
  covers(x: number, y: number): boolean
}

interface LineSegment {
  kind: "line"
  from: Point
  to: Point
}

interface ArcSegment {
  kind: "arc"
  center: Point
  radius: number
  from: Point
  to: Point
  fromAngle: number
  toAngle: number
  clockwise: boolean
}

type Segment = LineSegment | ArcSegment

/** One tag of the mark, with the attributes it carries. */
interface SvgElement {
  tag: string
  closing: boolean
  attributes: Record<string, string>
}

/** One command of a path, with the numbers that follow it. */
interface PathCommand {
  command: string
  values: number[]
}

// --- Public API ---------------------------------------------------------

/** Draws the mark in `svg` at `size` square pixels, as RGBA rows. */
export function drawMark(svg: string, size: number): Buffer {
  const shapes = readShapes(svg)
  const pixels = Buffer.alloc(size * size * 4)
  const step = VIEW_BOX / size
  const samples = SAMPLES * SAMPLES

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let red = 0
      let green = 0
      let blue = 0
      let covered = 0
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const sampleX = (x + (sx + 0.5) / SAMPLES) * step
          const sampleY = (y + (sy + 0.5) / SAMPLES) * step
          const paint = paintAt(shapes, sampleX, sampleY)
          if (!paint) continue
          red += paint.r
          green += paint.g
          blue += paint.b
          covered += 1
        }
      }
      if (covered === 0) continue
      const at = (y * size + x) * 4
      pixels[at] = Math.round(red / covered)
      pixels[at + 1] = Math.round(green / covered)
      pixels[at + 2] = Math.round(blue / covered)
      pixels[at + 3] = Math.round((covered / samples) * 255)
    }
  }
  return pixels
}

/** Encodes RGBA rows as a PNG file: one unfiltered row per line. */
export function encodePng(pixels: Buffer, size: number): Buffer {
  const stride = size * 4
  const rowLength = stride + 1
  const raw = Buffer.alloc(rowLength * size)
  for (let y = 0; y < size; y++) {
    // The leading filter byte of a row is 0: the row is stored as it is.
    pixels.copy(raw, y * rowLength + 1, y * stride, (y + 1) * stride)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // Bits per channel
  header[9] = 6 // Colour type: red, green, blue and alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ])
}

// --- Sampling -----------------------------------------------------------

/** The colour of the topmost shape covering the point, or null for bare canvas. */
function paintAt(shapes: Shape[], x: number, y: number): Color | null {
  let paint: Color | null = null
  for (const shape of shapes) {
    if (shape.covers(x, y)) paint = shape.color
  }
  return paint
}

// --- The SVG the marks are written in ------------------------------------

function readShapes(svg: string): Shape[] {
  const shapes: Shape[] = []
  // A group's paint falls through to the shapes it encloses: an older drawing of
  // the mark keeps its text lines in one stroked group.
  const groups: Array<Record<string, string>> = []
  for (const { tag, closing, attributes } of elements(svg)) {
    if (tag === "g") {
      if (closing) groups.pop()
      else groups.push(attributes)
      continue
    }
    const paint = Object.assign({}, ...groups, attributes)
    if (tag === "rect") {
      const corner = paint.rx === undefined ? 0 : numberOf(paint.rx)
      const width = numberOf(paint.width)
      const height = numberOf(paint.height)
      shapes.push(tile(width, height, corner, colorOf(paint.fill)))
    } else if (tag === "circle") {
      const center = { x: numberOf(paint.cx), y: numberOf(paint.cy) }
      shapes.push(disc(center, numberOf(paint.r), colorOf(paint.fill)))
    } else if (tag === "path") {
      const segments = readPath(paint.d)
      if (paint.stroke !== undefined) {
        shapes.push(stroked(segments, numberOf(paint["stroke-width"]), colorOf(paint.stroke)))
      }
      if (paint.fill !== undefined && paint.fill !== "none") {
        shapes.push(filled(segments, colorOf(paint.fill)))
      }
      if (paint.stroke === undefined && (paint.fill === undefined || paint.fill === "none")) {
        throw new Error("The icon SVG has a path with neither a stroke nor a fill.")
      }
    }
  }
  return shapes
}

function elements(svg: string): SvgElement[] {
  const found: SvgElement[] = []
  for (const match of svg.matchAll(/<(\/?)([a-z]+)\s*([^>]*)>/gi)) {
    const attributes: Record<string, string> = {}
    for (const attribute of (match[3] ?? "").matchAll(/([\w:-]+)="([^"]*)"/g)) {
      attributes[attribute[1] ?? ""] = attribute[2] ?? ""
    }
    found.push({
      tag: (match[2] ?? "").toLowerCase(),
      closing: match[1] === "/",
      attributes,
    })
  }
  return found
}

/** A number an element must give; a mark that leaves one out is a build error. */
function numberOf(value: string | undefined): number {
  const parsed = value === undefined ? Number.NaN : Number(value)
  if (Number.isNaN(parsed)) {
    throw new Error(`The icon SVG gives "${value ?? "nothing"}" where a number is needed.`)
  }
  return parsed
}

/** The colour of a 6-digit hex paint. */
function colorOf(value: string | undefined): Color {
  const hex = value?.startsWith("#") === true ? value.slice(1) : ""
  if (!/^[0-9a-f]{6}$/i.test(hex)) {
    throw new Error(`The icon SVG paints with "${value ?? "nothing"}"; only #rrggbb is read.`)
  }
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  }
}

// --- Shapes -------------------------------------------------------------

/** The tile: an opaque rect, its corners rounded by `corner`. */
function tile(width: number, height: number, corner: number, color: Color): Shape {
  const radius = Math.min(corner, width / 2, height / 2)
  return {
    color,
    covers(x, y) {
      if (x < 0 || y < 0 || x > width || y > height) return false
      const offX = Math.max(radius - x, 0, x - (width - radius))
      const offY = Math.max(radius - y, 0, y - (height - radius))
      return offX * offX + offY * offY <= radius * radius
    },
  }
}

/** The lamp: a filled circle. */
function disc(center: Point, radius: number, color: Color): Shape {
  return {
    color,
    covers(x, y) {
      return (x - center.x) ** 2 + (y - center.y) ** 2 <= radius * radius
    },
  }
}

/** A stroked path: the arch, drawn `width` wide with round caps and joins. */
function stroked(segments: Segment[], width: number, color: Color): Shape {
  const reach = width / 2
  return {
    color,
    covers(x, y) {
      return segments.some((segment) => distanceTo(segment, x, y) <= reach)
    },
  }
}

/** A filled path: its outline's area by the even-odd rule, so a ring is a hole. */
function filled(segments: Segment[], color: Color): Shape {
  return {
    color,
    covers(x, y) {
      let crossings = 0
      for (const segment of segments) crossings += crossingsIn(segment, x, y)
      return crossings % 2 === 1
    },
  }
}

// --- Strokes ------------------------------------------------------------

/** How far the point is from the segment's centre line. */
function distanceTo(segment: Segment, x: number, y: number): number {
  if (segment.kind === "line") return distanceToLine(segment, x, y)
  const reach = Math.hypot(x - segment.center.x, y - segment.center.y)
  const angle = Math.atan2(y - segment.center.y, x - segment.center.x)
  if (!insideArc(angle, segment)) {
    return Math.min(distance(segment.from, { x, y }), distance(segment.to, { x, y }))
  }
  return Math.abs(reach - segment.radius)
}

/** How far the point is from the line between the segment's ends. */
function distanceToLine(segment: LineSegment, x: number, y: number): number {
  const dx = segment.to.x - segment.from.x
  const dy = segment.to.y - segment.from.y
  const length = dx * dx + dy * dy
  if (length === 0) return Math.hypot(x - segment.from.x, y - segment.from.y)
  const along = ((x - segment.from.x) * dx + (y - segment.from.y) * dy) / length
  const reach = Math.min(1, Math.max(0, along))
  return Math.hypot(x - (segment.from.x + reach * dx), y - (segment.from.y + reach * dy))
}

function distance(from: Point, to: Point): number {
  return Math.hypot(to.x - from.x, to.y - from.y)
}

const FULL_TURN = Math.PI * 2

/** The angle as a turn from 0 to 2pi. */
function turn(angle: number): number {
  const wrapped = angle % FULL_TURN
  return wrapped < 0 ? wrapped + FULL_TURN : wrapped
}

/** True when the angle falls in the arc's span, running the way it sweeps. */
function insideArc(angle: number, arc: ArcSegment): boolean {
  const from = turn(arc.fromAngle)
  const to = turn(arc.toAngle)
  const at = turn(angle)
  const span = arc.clockwise ? turn(to - from) : turn(from - to)
  const offset = arc.clockwise ? turn(at - from) : turn(from - at)
  return offset <= span
}

// --- Fills --------------------------------------------------------------

/** How many times the ray through the point crosses the segment to its right. */
function crossingsIn(segment: Segment, x: number, y: number): number {
  if (segment.kind === "line") return crossesLine(segment, x, y) ? 1 : 0
  return crossesArc(segment, x, y)
}

function crossesLine(segment: LineSegment, x: number, y: number): boolean {
  const { from, to } = segment
  if ((from.y > y) === (to.y > y)) return false
  const along = (y - from.y) / (to.y - from.y)
  return from.x + along * (to.x - from.x) > x
}

function crossesArc(segment: ArcSegment, x: number, y: number): number {
  const down = y - segment.center.y
  const reach = segment.radius * segment.radius - down * down
  if (reach < 0) return 0
  const span = Math.sqrt(reach)
  let crossings = 0
  for (const at of [segment.center.x - span, segment.center.x + span]) {
    if (at <= x) continue
    const angle = Math.atan2(down, at - segment.center.x)
    if (insideArc(angle, segment)) crossings += 1
  }
  return crossings
}

// --- Paths --------------------------------------------------------------

/** How many numbers each path command takes. */
const ARITY: Record<string, number> = { A: 7, C: 6, H: 1, L: 2, M: 2, V: 1 }

/** How many lines a cubic curve is flattened into before it is sampled. */
const CURVE_STEPS = 12

const COMMAND = /([MmLlHhVvAaCcZz])|(-?\d*\.?\d+(?:[eE][-+]?\d+)?)/g

/** The line and arc segments a path's `d` outlines, curves flattened to lines. */
function readPath(d: string | undefined): Segment[] {
  if (d === undefined) throw new Error("The icon SVG has a path without a 'd'.")
  const segments: Segment[] = []
  let current: Point = { x: 0, y: 0 }
  let subpath: Point = current

  for (const { command, values } of commandGroups(d)) {
    const name = command.toUpperCase()
    const relative = command !== name
    if (name === "Z") {
      segments.push({ kind: "line", from: current, to: subpath })
      current = subpath
      continue
    }
    const arity = ARITY[name]
    if (arity === undefined) {
      throw new Error(`The icon SVG uses "${command}", which this renderer does not read.`)
    }
    if (values.length === 0 || values.length % arity !== 0) {
      const given = values.length
      throw new Error(`The icon SVG's "${command}" needs ${arity} numbers, not ${given}.`)
    }
    for (let at = 0; at < values.length; at += arity) {
      const step = values.slice(at, at + arity)
      if (name === "M" || name === "L") {
        const [x = 0, y = 0] = step
        const to = relative ? { x: current.x + x, y: current.y + y } : { x, y }
        if (name === "M" && at === 0) {
          subpath = to
        } else {
          segments.push({ kind: "line", from: current, to })
        }
        current = to
      } else if (name === "H") {
        const [x = 0] = step
        const to = { x: relative ? current.x + x : x, y: current.y }
        segments.push({ kind: "line", from: current, to })
        current = to
      } else if (name === "V") {
        const [y = 0] = step
        const to = { x: current.x, y: relative ? current.y + y : y }
        segments.push({ kind: "line", from: current, to })
        current = to
      } else if (name === "C") {
        const [x1 = 0, y1 = 0, x2 = 0, y2 = 0, x = 0, y = 0] = step
        const from = current
        const control1 = relative ? { x: current.x + x1, y: current.y + y1 } : { x: x1, y: y1 }
        const control2 = relative ? { x: current.x + x2, y: current.y + y2 } : { x: x2, y: y2 }
        const to = relative ? { x: current.x + x, y: current.y + y } : { x, y }
        let previous = from
        for (let along = 1; along <= CURVE_STEPS; along++) {
          const next = curvePoint(from, control1, control2, to, along / CURVE_STEPS)
          segments.push({ kind: "line", from: previous, to: next })
          previous = next
        }
        current = to
      } else {
        const arc = readArc(step, current, relative)
        segments.push(arc)
        current = arc.to
      }
    }
  }
  return segments
}

/** The point `along` of the way from `from` to `to`, through its two controls. */
function curvePoint(
  from: Point,
  control1: Point,
  control2: Point,
  to: Point,
  along: number,
): Point {
  const rest = 1 - along
  const start = rest * rest * rest
  const first = 3 * rest * rest * along
  const second = 3 * rest * along * along
  const end = along * along * along
  return {
    x: start * from.x + first * control1.x + second * control2.x + end * to.x,
    y: start * from.y + first * control1.y + second * control2.y + end * to.y,
  }
}

/** The path's commands, each with the numbers that follow it. */
function commandGroups(d: string): PathCommand[] {
  const found: PathCommand[] = []
  for (const match of d.matchAll(COMMAND)) {
    const command = match[1]
    if (command !== undefined) {
      found.push({ command, values: [] })
      continue
    }
    const value = match[2]
    if (value !== undefined) found.at(-1)?.values.push(Number(value))
  }
  return found
}

/**
 * The arc an "a" or "A" command draws.
 *
 * Its centre comes from the endpoint parameterisation of SVG 1.1 (F.6.5), where
 * a chord longer than the diameter grows the radius so a semicircle fits. Only
 * circular arcs are read: the rotation of an ellipse turns with its centre and
 * so moves nothing here, which is why the third number is skipped.
 */
function readArc(step: number[], from: Point, relative: boolean): ArcSegment {
  const [rx = 0, ry = 0, , largeArc = 0, sweep = 0, x = 0, y = 0] = step
  if (rx !== ry) {
    throw new Error(`The icon SVG draws an arc ${rx} by ${ry}; only circular arcs are read.`)
  }
  const to = relative ? { x: from.x + x, y: from.y + y } : { x, y }
  const half = { x: (to.x - from.x) / 2, y: (to.y - from.y) / 2 }
  const reach = Math.hypot(half.x, half.y)
  const radius = Math.max(rx, reach)
  const clockwise = sweep === 1
  const way = (largeArc === 1) === clockwise ? -1 : 1
  const inward = reach === 0 ? 0 : Math.sqrt(radius * radius - reach * reach) / reach
  const center = {
    x: (from.x + to.x) / 2 - way * inward * half.y,
    y: (from.y + to.y) / 2 + way * inward * half.x,
  }
  return {
    kind: "arc",
    center,
    radius,
    from,
    to,
    fromAngle: Math.atan2(from.y - center.y, from.x - center.x),
    toAngle: Math.atan2(to.y - center.y, to.x - center.x),
    clockwise,
  }
}

// --- PNG encoding -------------------------------------------------------

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, "latin1"), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

const CRC_TABLE: number[] = []
for (let index = 0; index < 256; index++) {
  let value = index
  for (let bit = 0; bit < 8; bit++) {
    value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }
  CRC_TABLE.push(value >>> 0)
}

/** The CRC-32 every PNG chunk is checked with. */
function crc32(bytes: Buffer): number {
  let crc = 0xffffffff
  for (const byte of bytes) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}
