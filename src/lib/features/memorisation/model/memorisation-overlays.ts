// DOM overlay helpers for the memorisation rules on a mushaf sheet.

/**
 * Paint a quiet rule under every learned run, in its own layer beneath the ink.
 *
 * One rule per contiguous run of memorised words on a printed line, so a range
 * wrapping onto the next row reads as a continuous mark rather than bars
 * through the glyphs. The spots the reader stumbles on are ruled in the same
 * layer, drawn after the learned rules so a word that is both reads as a
 * struggle.
 */
export function updateMemorisationLayer(el: HTMLElement, layer: HTMLElement | null): void {
  if (!layer) return
  layer.replaceChildren()
  const layerRect = layer.getBoundingClientRect()
  for (const line of el.querySelectorAll<HTMLElement>(".m-line.m-ayah")) {
    const words = Array.from(line.querySelectorAll<HTMLElement>(".m-word"))
    paintRuns(words, layer, layerRect, "m-memorised", "m-memorisation-rule")
    paintRuns(words, layer, layerRect, "m-struggled", "m-struggle-rule")
  }
}

/** One rule per contiguous run of words carrying `marked`, named `rule`. */
function paintRuns(
  words: HTMLElement[],
  layer: HTMLElement,
  layerRect: DOMRect,
  marked: string,
  rule: string,
): void {
  let index = 0
  while (index < words.length) {
    const start = words[index]
    if (!start?.classList.contains(marked)) {
      index += 1
      continue
    }
    let end = index
    while (end + 1 < words.length) {
      const next = words[end + 1]
      if (!next?.classList.contains(marked)) break
      end += 1
    }
    const finish = words[end]
    if (finish) paintRule(layer, layerRect, start, finish, rule)
    index = end + 1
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
  ruleClass: string,
): void {
  const first = start.getBoundingClientRect()
  const last = finish.getBoundingClientRect()
  const fontSize = Number.parseFloat(getComputedStyle(start).fontSize) || 16
  const cushion = fontSize * 0.1
  const rule = document.createElement("span")
  rule.className = ruleClass
  rule.style.left = `${last.left - layerRect.left - cushion}px`
  rule.style.width = `${first.right - last.left + cushion * 2}px`
  rule.style.top = `${first.bottom - layerRect.top - fontSize * 0.12}px`
  layer.append(rule)
}
