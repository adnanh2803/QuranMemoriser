/**
 * Follow-the-recitation: a reader preference that survives a reload.
 *
 * The engine owns the stored flag only. Leaving the ayah list is the reader's
 * business, so it arrives as a callback rather than a second responsibility.
 */
const STORAGE_KEY = "qm.followRecitation"

export class ReaderFollow {
  enabled = $state(localStorage.getItem(STORAGE_KEY) === "true")

  constructor(private readonly onEnable?: () => void) {}

  set(enabled: boolean): void {
    this.enabled = enabled
    localStorage.setItem(STORAGE_KEY, String(enabled))
    if (enabled) this.onEnable?.()
  }
}
