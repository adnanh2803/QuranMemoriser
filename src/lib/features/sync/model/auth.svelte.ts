/**
 * The signed-in account: a magic link or Google, over the Supabase project.
 *
 * The app is static, so the project and its public anon key are entered once in
 * the account panel and kept on this device; the session's tokens are kept the
 * same way, and the sync layer asks this engine for a token that is still valid.
 * Nothing here touches the progress stores — signing in only unlocks syncing.
 */
import { SupabaseRest } from "../data/supabase-rest"
import type { SyncSession, SyncSessionStore, SyncSettingsStore } from "../data/sync-storage"

export class AuthEngine {
  session = $state<SyncSession | null>(null)
  error = $state<string | null>(null)
  busy = $state(false)
  /** Whether a project has been connected on this device. */
  configured = $state(false)
  /** Whether the project enabled Google, or null until that is known. */
  googleEnabled = $state<boolean | null>(null)
  /** Called once a session exists, so the first sync can follow a sign-in. */
  onSignedIn: () => void = () => {}

  private client: SupabaseRest | null = null

  constructor(
    private readonly settings: SyncSettingsStore,
    private readonly sessions: SyncSessionStore,
  ) {}

  get rest(): SupabaseRest | null {
    return this.client
  }

  get signedIn(): boolean {
    return this.session !== null
  }

  /** Whether the project is built into the app, so every reader just signs in. */
  get builtIn(): boolean {
    return this.settings.builtIn !== null
  }

  get email(): string | null {
    return this.session?.email ?? null
  }

  /** The app's own address, which a sign-in redirect returns to. */
  get appUrl(): string {
    return `${location.origin}${location.pathname}`
  }

  /**
   * The redirect URI the project's Google OAuth client must allow: Google
   * returns to Supabase, and Supabase returns here.
   */
  get googleCallback(): string | null {
    const url = this.client?.url
    return url === undefined ? null : `${url}/auth/v1/callback`
  }

  /** Restore the saved project and session, and finish a sign-in redirect. */
  async init(): Promise<void> {
    const settings = this.settings.load()
    if (settings === null) {
      this.configured = false
      return
    }
    this.configured = true
    this.client = new SupabaseRest(settings)
    void this.refreshProviders()
    if (await this.finishRedirect()) return
    const saved = this.sessions.load()
    if (saved !== null) this.session = (await this.refreshIfNeeded(saved)) ?? saved
  }

  /** Connect a project by its URL and public anon key. */
  async connect(url: string, anonKey: string): Promise<void> {
    this.busy = true
    this.error = null
    try {
      this.client = new SupabaseRest(this.settings.save(url, anonKey))
      this.configured = true
      void this.refreshProviders()
      await this.finishRedirect()
    } catch (error) {
      this.error = messageOf(error)
    } finally {
      this.busy = false
    }
  }

  /** Forget the project and every token on this device. */
  disconnect(): void {
    this.sessions.save(null)
    this.settings.clear()
    this.session = null
    this.client = null
    this.configured = false
    this.googleEnabled = null
  }

  /** Send a magic link to the address; the link returns here signed in. */
  async sendMagicLink(email: string): Promise<void> {
    const client = this.client
    if (client === null) {
      this.error = "Connect your Supabase project first"
      return
    }
    this.busy = true
    this.error = null
    try {
      await client.signInWithEmail(email)
    } catch (error) {
      this.error = messageOf(error)
    } finally {
      this.busy = false
    }
  }

  /** Leave the app for Google's sign-in page, which returns with tokens. */
  signInWithGoogle(): void {
    const client = this.client
    if (client === null) {
      this.error = "Connect your Supabase project first"
      return
    }
    location.assign(client.signInWithProvider("google", this.appUrl))
  }

  async signOut(): Promise<void> {
    const client = this.client
    const session = this.session
    this.session = null
    this.sessions.save(null)
    if (client === null || session === null) return
    try {
      await client.signOut(session)
    } catch {
      // A session already gone on the server needs no second attempt here.
    }
  }

  /** A token valid for the next request, refreshed shortly before it expires. */
  async token(): Promise<string | null> {
    const session = this.session
    if (session === null) return null
    const fresh = (await this.refreshIfNeeded(session)) ?? session
    this.session = fresh
    return fresh.accessToken
  }

  /**
   * Ask the project which providers it enabled, so no button goes nowhere.
   *
   * The panel asks again when it opens, so turning Google on in the dashboard
   * takes effect without reloading the app.
   */
  async refreshProviders(): Promise<void> {
    const client = this.client
    if (client === null) return
    try {
      const providers = await client.providers()
      this.googleEnabled = providers?.google ?? null
    } catch {
      this.googleEnabled = null
    }
  }

  private async refreshIfNeeded(session: SyncSession): Promise<SyncSession | null> {
    if (session.expiresAt > Date.now() + 60_000) return null
    const client = this.client
    if (client === null) return null
    try {
      const fresh = await client.refresh(session)
      if (fresh === null) {
        this.session = null
        this.sessions.save(null)
        this.error = "The session expired — sign in again"
        return null
      }
      this.sessions.save(fresh)
      return fresh
    } catch (error) {
      this.error = messageOf(error)
      return null
    }
  }

  /** Adopt the tokens a sign-in redirect left in the hash, then hide them. */
  private async finishRedirect(): Promise<boolean> {
    const client = this.client
    if (client === null || !location.hash.includes("access_token")) return false
    try {
      const session = await client.sessionFromHash(location.hash)
      if (session === null) return false
      this.session = session
      this.sessions.save(session)
      this.error = null
      history.replaceState(null, "", `${location.pathname}${location.search}`)
      this.onSignedIn()
      return true
    } catch (error) {
      this.error = messageOf(error)
      return false
    }
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
