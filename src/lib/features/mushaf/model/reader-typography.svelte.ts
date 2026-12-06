/**
 * The reader's sheet typography, persisted as it changes.
 *
 * One reactive value is shared by the sheet and the controls; every change is
 * written through, so a reload keeps the reader's spacing and alignment. The type
 * size is not a setting: the sheet always takes the size the stage fits.
 */
import {
  DEFAULT_TYPOGRAPHY,
  loadTypography,
  type SheetTypography,
  saveTypography,
} from "./typography"

export class ReaderTypography {
  value = $state<SheetTypography>(loadTypography())

  /** Apply a spacing/alignment change and keep it for the next visit. */
  apply(next: SheetTypography): void {
    this.value = next
    saveTypography(next)
  }

  /** Return to the printed page's own spacing and justification. */
  reset(): void {
    this.apply({ ...DEFAULT_TYPOGRAPHY })
  }
}
