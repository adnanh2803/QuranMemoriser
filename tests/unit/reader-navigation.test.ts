import { describe, expect, it, vi } from "vitest"
import type { MushafMeta, SurahSummary } from "../../src/lib/domain/schemas"
import {
  keyTurn,
  ReaderNavigation,
  swipeTurn,
  turnDirectionFor,
} from "../../src/lib/features/mushaf/model/reader-navigation.svelte"
import { LAST_PAGE_KEY, PAGE_COUNT } from "../../src/lib/features/mushaf/model/reader-page"

const surahs = [{ surah: 2, firstPage: 3 }] as unknown as SurahSummary[]
const meta = {
  juzPages: Array.from({ length: 30 }, (_, index) => index * 20 + 1),
} as MushafMeta

function navigation(onNavigate?: () => void): ReaderNavigation {
  return new ReaderNavigation({ surahs: () => surahs, meta: () => meta, onNavigate })
}

describe("ReaderNavigation", () => {
  it("clamps pages, records the last page, and sets the slide direction", () => {
    const nav = navigation()
    nav.showPage(999)
    expect(nav.current).toBe(PAGE_COUNT)
    expect(nav.turnDirection).toBe(-1)
    expect(localStorage.getItem(LAST_PAGE_KEY)).toBe(String(PAGE_COUNT))

    nav.showPage(1)
    expect(nav.turnDirection).toBe(1)
    nav.turn(2)
    expect(nav.current).toBe(3)
  })

  it("notifies the shell only for real page changes", () => {
    const onNavigate = vi.fn()
    const nav = navigation(onNavigate)
    nav.showPage(3)
    expect(onNavigate).toHaveBeenCalledTimes(1)
    nav.setCurrent(4)
    expect(onNavigate).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem(LAST_PAGE_KEY)).toBe("4")
  })

  it("resolves surah and juz targets", () => {
    const nav = navigation()
    expect(nav.goToSurah(2)).toBe(true)
    expect(nav.current).toBe(3)
    expect(nav.goToSurah(99)).toBe(false)
    expect(nav.goToJuz(3)).toBe(true)
    expect(nav.current).toBe(41)
    expect(nav.goToJuz(99)).toBe(false)
  })
})

describe("navigation gestures", () => {
  it("maps navigation keys to turns", () => {
    const key = (value: string) => ({ key: value }) as KeyboardEvent
    expect(keyTurn(key("ArrowLeft"))).toBe(1)
    expect(keyTurn(key("PageUp"))).toBe(-1)
    expect(keyTurn(key("Home"))).toBe("first")
    expect(keyTurn(key("End"))).toBe("last")
    expect(keyTurn(key("ArrowDown"))).toBeNull()
  })

  it("turns only on a decisive horizontal swipe", () => {
    const origin = { x: 100, y: 100 }
    const swipe = (x: number, y: number) => ({ clientX: x, clientY: y }) as PointerEvent
    expect(swipeTurn(origin, swipe(180, 105), false)).toBe(1)
    expect(swipeTurn(origin, swipe(20, 105), false)).toBe(-1)
    expect(swipeTurn(origin, swipe(180, 100), true)).toBeNull()
    expect(swipeTurn(origin, swipe(120, 100), false)).toBeNull()
    expect(turnDirectionFor(1, 2)).toBe(-1)
    expect(turnDirectionFor(2, 1)).toBe(1)
  })
})
