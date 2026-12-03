// DOM overlay helpers for the memorisation rules on a mushaf sheet.

/**
 * Paint a quiet rule under every learned run, in its own layer beneath the ink.
 *
 * One rule per contiguous run of memorised words on a printed line, so a range
 * wrapping onto the next row reads as a continuous mark rather than bars
 * through the glyphs.
 */
export function updateMemorisationLayer(el: HTMLElement, layer: HTMLElement | null): void {
  if (!layer) return
  layer.replaceChildren()
  const layerRect = layer.getBoundingClientRect()
  for (const line of el.querySelectorAll<HTMLElement>(".m-line.m-ayah")) {
    const words = Array.from(line.querySelectorAll<HTMLElement>(".m-word"))
    let index = 0
    while (index < words.length) {
      const start = words[index]
      if (!start?.classList.contains("m-memorised")) {
        index += 1
        continue
      }
      let end = index
      while (end + 1 < words.length) {
        const next = words[end + 1]
        if (!next?.classList.contains("m-memorised")) break
        end += 1
      }
      const finish = words[end]
      if (finish) paintRule(layer, layerRect, start, finish)
      index = end + 1
    }
  }
}

/**
 * One rule under a run. The line box is taller than the glyphs, so the rule sits
 * just inside its lower edge — below the descenders, never through the ink.
 */
function paintRule(
  layer: HTMLElement,
  layerRect: DOMRect,
  start: HTMLElement,
  finish: HTMLElement,
): void {
  const first = start.getBoundingClientRect()
  const last = finish.getBoundingClientRect()
  const fontSize = Number.parseFloat(getComputedStyle(start).fontSize) || 16
  const cushion = fontSize * 0.1
  const rule = document.createElement("span")
  rule.className = "m-memorisation-rule"
  rule.style.left = `${last.left - layerRect.left - cushion}px`
  rule.style.width = `${first.right - last.left + cushion * 2}px`
  rule.style.top = `${first.bottom - layerRect.top - fontSize * 0.12}px`
  layer.append(rule)
}
