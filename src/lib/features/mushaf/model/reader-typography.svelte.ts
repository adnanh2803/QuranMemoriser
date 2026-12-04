/**
 * The reader's sheet typography, persisted as it changes.
 *
 * One reactive value is shared by the sheet and the controls; every change is
 * written through, so a reload keeps the reader's spacing and alignment.
 */
import {
  clampSizeScale,
  DEFAULT_TYPOGRAPHY,
  loadTypography,
  type SheetTypography,
  saveTypography,
  SIZE_STEP,
} from "./typography"

export class ReaderTypography {
  value = $state<SheetTypography>(loadTypography())

  /** The sheet's zoom above the print size that fit the stage. */
  get sizeScale(): number {
    return this.value.sizeScale
  }

  /** Apply a spacing/alignment change and keep it for the next visit. */
  apply(next: SheetTypography): void {
    this.value = next
    saveTypography(next)
  }

  /** One step larger; above the fit the page is dragged around the screen. */
  increaseSize(): void {
    this.apply({ ...this.value, sizeScale: clampSizeScale(this.value.sizeScale + SIZE_STEP) })
  }

  decreaseSize(): void {
    this.apply({ ...this.value, sizeScale: clampSizeScale(this.value.sizeScale - SIZE_STEP) })
  }

  /** Back to the size the stage fits exactly. */
  resetSize(): void {
    this.apply({ ...this.value, sizeScale: 1 })
  }

  /** Return to the printed page's own spacing and justification. */
  reset(): void {
    this.apply({ ...DEFAULT_TYPOGRAPHY })
  }
}
