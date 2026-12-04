/**
 * What the sync layer keeps on this device besides the progress itself: where
 * the Supabase project is, the session tokens, and the snapshot of what was last
 * exchanged with the server.
 *
 * The snapshot is what makes a delete travel: a saved thing that is in it but no
 * longer locally has to be removed on the server, and one that is only local is
 * new to it.
 */
import { z } from "zod"

const SETTINGS_KEY = "qm.sync"
const SESSION_KEY = "qm.syncSession"
const SNAPSHOT_KEY = "qm.syncSnapshot"

const settingsSchema = z.object({
  url: z
    .string()
    .url()
    .refine((url) => url.startsWith("https://"), "The project URL must use https"),
  anonKey: z.string().min(20),
})

const sessionSchema = z.object({
  accessToken: z.string().min(10),
  refreshToken: z.string().min(10),
  /** When the access token expires, in milliseconds since the epoch. */
  expiresAt: z.number().int().min(0),
  /** The account's id: the storage bucket reads it from the file's path. */
  userId: z.string().min(1),
  email: z.string().nullable().default(null),
})

const snapshotSchema = z.object({
  lastSyncAt: z.string().nullable().default(null),
  /** The identity (`kind:key`) and payload hash of every exchanged item. */
  items: z.record(z.string(), z.string()).default({}),
})

export type SyncSettings = z.infer<typeof settingsSchema>
export type SyncSession = z.infer<typeof sessionSchema>
export type SyncSnapshot = z.infer<typeof snapshotSchema>

const EMPTY_SNAPSHOT: SyncSnapshot = { lastSyncAt: null, items: {} }

/**
 * The project the app was built against, so any reader only has to sign in.
 *
 * The anon key is the public one Supabase gives every client of the project;
 * row-level security, not the key, decides who reads which row. Set the two
 * variables in the site's build environment; a device can still enter its own
 * project when none was built in.
 */
export function builtInSettings(): SyncSettings | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !anonKey) return null
  const parsed = settingsSchema.safeParse({ url, anonKey })
  return parsed.success ? parsed.data : null
}

/** The Supabase project and its public anon key, stored on this device only. */
export class SyncSettingsStore {
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> = localStorage) {}

  /** The project built into the app, or null when a device must enter one. */
  get builtIn(): SyncSettings | null {
    return builtInSettings()
  }

  /** A project entered on this device, else the one built into the app. */
  load(): SyncSettings | null {
    const raw = this.storage.getItem(SETTINGS_KEY)
    if (raw === null) return this.builtIn
    const parsed = settingsSchema.safeParse(readJson(raw))
    return parsed.success ? parsed.data : this.builtIn
  }

  /** Store the project URL and its anon key; throws when either is unusable. */
  save(url: string, anonKey: string): SyncSettings {
    const settings = settingsSchema.parse({ url: url.trim(), anonKey: anonKey.trim() })
    this.storage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    return settings
  }

  clear(): void {
    this.storage.setItem(SETTINGS_KEY, "")
  }
}

/** The signed-in session's tokens; kept out of the visible settings. */
export class SyncSessionStore {
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> = localStorage) {}

  load(): SyncSession | null {
    const raw = this.storage.getItem(SESSION_KEY)
    if (raw === null) return null
    const parsed = sessionSchema.safeParse(readJson(raw))
    return parsed.success ? parsed.data : null
  }

  save(session: SyncSession | null): void {
    this.storage.setItem(SESSION_KEY, session === null ? "" : JSON.stringify(session))
  }
}

/** What the last exchange sent and received, so the next one can diff it. */
export class SyncSnapshotStore {
  constructor(private readonly storage: Pick<Storage, "getItem" | "setItem"> = localStorage) {}

  load(): SyncSnapshot {
    const raw = this.storage.getItem(SNAPSHOT_KEY)
    if (raw === null) return { ...EMPTY_SNAPSHOT, items: {} }
    const parsed = snapshotSchema.safeParse(readJson(raw))
    return parsed.success ? parsed.data : { ...EMPTY_SNAPSHOT, items: {} }
  }

  save(snapshot: SyncSnapshot): void {
    this.storage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot))
  }
}

function readJson(raw: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    // A corrupt store reads as absent; the next sync rewrites it.
    return null
  }
}
