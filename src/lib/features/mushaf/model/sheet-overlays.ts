// DOM overlay helpers for MushafSheet bookmarks.

/** Paint saved bookmark bands/ribbons into a dedicated layer beneath word ink. */
export function updateBookmarkLayer(el: HTMLElement, layer: HTMLElement | null): void {
  if (!layer) return
  layer.replaceChildren()
  const layerRect = layer.getBoundingClientRect()
  let previousLineMarked = false
  for (const line of el.querySelectorAll<HTMLElement>(".m-line.m-ayah")) {
    const words = Array.from(line.querySelectorAll<HTMLElement>(".m-word"))
    for (let index = 0; index < words.length; index++) {
      const start = words[index]
      if (!start?.classList.contains("m-bookmark-start")) continue
      let end = index
      while (end + 1 < words.length) {
        const next = words[end + 1]
        if (
          !next ||
          !(next.classList.contains("m-bookmarked") || next.classList.contains("m-word-bookmarked"))
        ) {
          break
        }
        end++
      }
      const finish = words[end]
      if (!finish) continue
      const first = start.getBoundingClientRect()
      const last = finish.getBoundingClientRect()
      const fontSize = Number.parseFloat(getComputedStyle(start).fontSize) || 16
      const cushion = fontSize * 0.18
      const top = first.top - layerRect.top + fontSize * 0.13
      const height = first.height - fontSize * 0.26
      const band = document.createElement("span")
      band.className = "m-bookmark-band"
      band.style.left = `${last.left - layerRect.left - cushion}px`
      band.style.top = `${top}px`
      band.style.width = `${first.right - last.left + cushion * 2}px`
      band.style.height = `${height}px`
      layer.append(band)
      // One ribbon marks the saved range, not every wrapped row.
      if (index === 0 && previousLineMarked) continue
      const bandRight = first.right - layerRect.left + cushion
      const flagWidth = fontSize * 0.3
      const flagHeight = fontSize * 0.42
      const flag = document.createElement("span")
      flag.className = "m-bookmark-flag"
      flag.style.left = `${bandRight - flagWidth + fontSize * 0.02}px`
      flag.style.top = `${top - flagHeight + fontSize * 0.12}px`
      flag.style.width = `${flagWidth}px`
      flag.style.height = `${flagHeight}px`
      layer.append(flag)
    }
    const lineEnd = words[words.length - 1]
    previousLineMarked =
      !!lineEnd &&
      (lineEnd.classList.contains("m-bookmarked") ||
        lineEnd.classList.contains("m-word-bookmarked"))
  }
}

