/**
 * Cross-device progress: what is saved here pushed to a Supabase project, and
 * what another device saved pulled back.
 *
 * The local stores stay the source of truth. A sync sends only what changed
 * since the last exchange, so learning a range offline is never lost, and it
 * applies what arrives to the same stores, so a phone and a tablet converge.
 * Two devices learning different ranges both keep theirs; the same range edited
 * on both is last writer wins, since each row carries one timestamp.
 */
import type { SelectionRun } from "../../../domain/schemas"
import type { VoiceRecording } from "../../memorisation/data/microphone-recorder"
import type { TakeSync } from "../../memorisation/model/practice-voice"
import type { ReaderBookmarks } from "../../mushaf/model/reader-bookmarks.svelte"
import type { ReaderMemorisation } from "../../memorisation/model/reader-memorisation.svelte"
import type { ReaderPlan } from "../../memorisation/model/reader-plan.svelte"
import {
  applyRemote,
  type LocalProgress,
  localItems,
  mergePlan,
  planFromRow,
  planRow,
  pushBatch,
  type RemoteItem,
  snapshotOf,
} from "../data/progress-map"
import type { SupabaseRest } from "../data/supabase-rest"
import type { SyncSnapshotStore } from "../data/sync-storage"
import type { AuthEngine } from "./auth.svelte"

/** How long a request waits for more local changes before it is sent. */
const SETTLE_MS = 4000

/** Whether a change is pushed without the reader asking. */
const AUTO_KEY = "qm.syncAuto"

export interface SyncDeps {
  auth: AuthEngine
  snapshot: SyncSnapshotStore
}

/** The reader's progress stores, attached once the reader has built them. */
export interface SyncStores {
  bookmarks: ReaderBookmarks
  memorisation: ReaderMemorisation
  plan: ReaderPlan
}

/** How often local changes are looked for; a change then waits to settle. */
const CHECK_MS = 5000

export class SyncEngine {
  state = $state<"idle" | "syncing">("idle")
  error = $state<string | null>(null)
  lastSyncAt: string | null = null
  auto = $state(localStorage.getItem(AUTO_KEY) !== "false")

  /** Where the reader's own voice goes and comes from while sync is on. */
  readonly takes: TakeSync = {
    save: (mark, recording) => void this.saveTake(mark, recording),
    load: (mark) => this.loadTake(mark),
  }

  private stores: SyncStores | null = null
  private settleTimer: ReturnType<typeof setTimeout> | null = null
  private checkTimer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly deps: SyncDeps) {}

  get auth(): AuthEngine {
    return this.deps.auth
  }

  get configured(): boolean {
    return this.deps.auth.configured
  }

  /**
   * Take the reader's stores; local changes are then looked for on a timer, so
   * no reader action has to remember to ask for a sync, and the first exchange
   * follows a sign-in.
   */
  attach(stores: SyncStores): void {
    this.stores = stores
    if (this.checkTimer !== null) clearInterval(this.checkTimer)
    this.checkTimer = setInterval(() => this.check(), CHECK_MS)
  }

  setAuto(auto: boolean): void {
    this.auto = auto
    localStorage.setItem(AUTO_KEY, String(auto))
  }

  /**
   * Exchange everything now. A sync nobody asked for stays quiet when it cannot
   * run, so opening the app signed out shows no error; the panel's own button
   * says why it did nothing.
   */
  async syncNow(manual = false): Promise<void> {
    const auth = this.deps.auth
    const rest = auth.rest
    const token = await auth.token()
    if (rest === null || token === null) {
      if (manual) this.error = "Sign in to sync"
      return
    }
    if (this.state === "syncing") return
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (manual) this.error = "You are offline — progress stays on this device"
      return
    }
    this.state = "syncing"
    this.error = null
    try {
      await this.exchange(rest, token)
      this.lastSyncAt = new Date().toISOString()
    } catch (error) {
      this.error = messageOf(error)
    } finally {
      this.state = "idle"
    }
  }

  /** Ask for a sync once the local changes have settled, when auto is on. */
  localChanged(): void {
    if (!this.auto || !this.deps.auth.signedIn) return
    if (this.settleTimer !== null) clearTimeout(this.settleTimer)
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null
      void this.syncNow()
    }, SETTLE_MS)
  }

  /** Push once local changes settle, without asking the reader first. */
  private check(): void {
    if (this.stores === null || !this.deps.auth.signedIn) return
    const current = JSON.stringify(snapshotOf(this.local()))
    if (current === JSON.stringify(this.deps.snapshot.load().items)) return
    this.localChanged()
  }

  /** Keep the reader's own recitation of a range for their other devices. */
  async saveTake(mark: SelectionRun, recording: VoiceRecording): Promise<void> {
    const auth = this.deps.auth
    const rest = auth.rest
    const session = auth.session
    const token = await auth.token()
    if (rest === null || session === null || token === null) return
    if (typeof navigator !== "undefined" && !navigator.onLine) return
    const key = addonFor(mark)
    try {
      const path = `${session.userId}/${key}.webm`
      await rest.upload(path, recording.blob, token)
      await rest.upsert(
        "progress_recordings",
        [{ key, path, duration_ms: Math.round(recording.durationMs) }],
        token,
      )
    } catch (error) {
      this.error = messageOf(error)
    }
  }

  private async loadTake(mark: SelectionRun): Promise<VoiceRecording | null> {
    const auth = this.deps.auth
    const rest = auth.rest
    const token = await auth.token()
    if (rest === null || token === null) return null
    const key = addonFor(mark)
    try {
      const rows = await rest.select<{ path: string; duration_ms: number }>(
        "progress_recordings",
        `select=path,duration_ms&key=eq.${encodeURIComponent(key)}`,
        token,
      )
      const row = rows[0]
      if (row === undefined) return null
      const blob = await rest.download(row.path, token)
      if (blob === null) return null
      return { blob, url: URL.createObjectURL(blob), durationMs: row.duration_ms }
    } catch (error) {
      this.error = messageOf(error)
      return null
    }
  }

  private async exchange(rest: SupabaseRest, token: string): Promise<void> {
    const snapshot = this.deps.snapshot.load()
    const local = this.local()
    const batch = pushBatch(snapshot.items, localItems(local))
    const rows = [
      ...batch.upserts.map((item) => ({
        kind: item.kind,
        key: item.key,
        payload: item.payload,
        deleted: false,
      })),
      ...batch.deletes.map((item) => ({
        kind: item.kind,
        key: item.key,
        payload: {},
        deleted: true,
      })),
    ]
    if (rows.length > 0) await rest.upsert("progress_items", rows, token)

    const remote = await rest.select<RemoteItem>(
      "progress_items",
      "select=kind,key,payload,deleted",
      token,
    )
    this.adopt(applyRemote(local, remote))
    await this.exchangePlan(rest, token)
    this.deps.snapshot.save({
      lastSyncAt: new Date().toISOString(),
      items: snapshotOf(this.local()),
    })
  }

  /** The plan is one row: the newer settings win, the busier day wins each day. */
  private async exchangePlan(rest: SupabaseRest, token: string): Promise<void> {
    const plan = this.stores?.plan
    if (plan === undefined) return
    const local = plan.current()
    const rows = await rest.select<{ settings: unknown; log: unknown; updated_at: string }>(
      "progress_plans",
      "select=settings,log,updated_at",
      token,
    )
    const row = rows[0]
    if (row === undefined) {
      await rest.upsert("progress_plans", [planRow(local)], token)
      return
    }
    const updatedAt = Date.parse(row.updated_at)
    const remote = planFromRow(row.settings, row.log, Number.isNaN(updatedAt) ? 0 : updatedAt)
    const merged = remote === null ? local : mergePlan(local, remote)
    const error = plan.adopt(merged)
    if (error) this.error = error
    await rest.upsert("progress_plans", [planRow(merged)], token)
  }

  private local(): LocalProgress {
    const stores = this.stores
    return {
      bookmarks: stores?.bookmarks.saved ?? [],
      wordRanges: stores?.bookmarks.wordRanges ?? [],
      marks: stores?.memorisation.marks ?? [],
    }
  }

  private adopt(progress: LocalProgress): void {
    const stores = this.stores
    if (stores === null) return
    const booksError = stores.bookmarks.apply(progress.bookmarks, progress.wordRanges)
    if (booksError) this.error = booksError
    const markError = stores.memorisation.apply(progress.marks)
    if (markError) this.error = markError
  }
}

/** A range's name as a storage object: its slots, without the separators. */
function addonFor(mark: SelectionRun): string {
  const start = mark.start
  const end = mark.end
  return `${start.surah}-${start.ayah}-${start.word}_${end.surah}-${end.ayah}-${end.word}`
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
