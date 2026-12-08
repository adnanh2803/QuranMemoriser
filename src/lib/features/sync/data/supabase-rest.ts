/**
 * The Supabase project, reached over its REST API.
 *
 * The app is a static PWA and the Supabase client is a library the page would
 * have to be rebuilt with, so the few endpoints the sync layer needs are called
 * directly: GoTrue for sign-in and tokens, PostgREST for the progress rows, and
 * Storage for the reader's own recitations. The anon key is the public one the
 * project dashboard shows; row-level security, not the key, protects the rows.
 */
import type { SyncSession, SyncSettings } from "./sync-storage"

/** The request function, injected so tests never touch the network. */
export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>

export type SyncProvider = "google"

export class SupabaseRest {
  constructor(
    private readonly settings: SyncSettings,
    private readonly request: FetchLike = (url, init) => fetch(url, init),
  ) {}

  /** The project's base URL, as every endpoint below is built from it. */
  get url(): string {
    return this.settings.url.replace(/\/$/, "")
  }

  /** Send a magic link (or a sign-up link) to an email address. */
  async signInWithEmail(email: string): Promise<void> {
    const response = await this.request(`${this.url}/auth/v1/otp`, {
      method: "POST",
      headers: this.headers(),
      body: JSON.stringify({ email: email.trim(), create_user: true }),
    })
    await this.expect(response)
  }

  /** Google's sign-in page, which returns to the app with tokens in the hash. */
  signInWithProvider(provider: SyncProvider, redirectTo: string): string {
    const query = new URLSearchParams({ provider, redirect_to: redirectTo })
    return `${this.url}/auth/v1/authorize?${query.toString()}`
  }

  /**
   * The sign-in providers the project has enabled, from its public settings.
   *
   * Asking first keeps a button for a provider that was never enabled in the
   * dashboard from sending the reader to the endpoint's raw JSON error.
   */
  async providers(): Promise<{ google: boolean } | null> {
    const response = await this.request(`${this.url}/auth/v1/settings`, {
      headers: this.headers(),
    })
    if (!response.ok) return null
    const body = (await response.json()) as { external?: Record<string, boolean> }
    return { google: body.external?.google === true }
  }

  /** Read the tokens a sign-in redirect left in the URL's hash, if any. */
  async sessionFromHash(hash: string): Promise<SyncSession | null> {
    const params = new URLSearchParams(hash.replace(/^#/, ""))
    const accessToken = params.get("access_token")
    const refreshToken = params.get("refresh_token")
    if (!accessToken || !refreshToken) {
      const failure = params.get("error_description") ?? params.get("error")
      if (failure) throw new Error(failure)
      return null
    }
    const expiresIn = Number(params.get("expires_in") ?? 0)
    return this.sessionOf(accessToken, refreshToken, expiresIn)
  }

  /** Trade a refresh token for a fresh access token. */
  async refresh(session: SyncSession): Promise<SyncSession | null> {
    const response = await this.request(
      `${this.url}/auth/v1/token?grant_type=refresh_token`,
      {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ refresh_token: session.refreshToken }),
      },
    )
    if (!response.ok) return null
    const body = (await response.json()) as {
      access_token?: string
      refresh_token?: string
      expires_in?: number
    }
    if (!body.access_token || !body.refresh_token) return null
    return this.sessionOf(body.access_token, body.refresh_token, body.expires_in ?? 0)
  }

  /** End the session on the server; a failure leaves the local tokens alone. */
  async signOut(session: SyncSession): Promise<void> {
    await this.request(`${this.url}/auth/v1/logout`, {
      method: "POST",
      headers: this.headers(session.accessToken),
    })
  }

  /** The project's row for the signed-in reader, if the table has one. */
  async select<T>(table: string, query: string, token: string): Promise<T[]> {
    const response = await this.request(`${this.url}/rest/v1/${table}?${query}`, {
      headers: this.headers(token),
    })
    await this.expect(response)
    return (await response.json()) as T[]
  }

  /** Insert the rows, or update the row already stored under their key. */
  async upsert(table: string, rows: unknown[], token: string): Promise<void> {
    if (rows.length === 0) return
    const response = await this.request(`${this.url}/rest/v1/${table}`, {
      method: "POST",
      headers: {
        ...this.headers(token),
        "content-type": "application/json",
        prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
    })
    await this.expect(response)
  }

  /** Upload one file to the private bucket, replacing an older attempt. */
  async upload(path: string, blob: Blob, token: string): Promise<void> {
    const response = await this.request(
      `${this.url}/storage/v1/object/recordings/${path}`,
      {
        method: "POST",
        headers: {
          ...this.headers(token),
          "content-type": blob.type || "audio/webm",
          "x-upsert": "true",
        },
        body: blob,
      },
    )
    await this.expect(response)
  }

  /** Download one file from the private bucket, or null when it is absent. */
  async download(path: string, token: string): Promise<Blob | null> {
    const response = await this.request(
      `${this.url}/storage/v1/object/recordings/${path}`,
      { headers: this.headers(token) },
    )
    if (response.status === 404) return null
    await this.expect(response)
    return await response.blob()
  }

  private headers(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
      apikey: this.settings.anonKey,
      accept: "application/json",
    }
    if (token) headers.authorization = `Bearer ${token}`
    return headers
  }

  private async expect(response: Response): Promise<void> {
    if (response.ok) return
    let detail = `HTTP ${response.status}`
    try {
      const body = (await response.json()) as {
        error_description?: string
        msg?: string
        message?: string
        error?: string
      }
      detail = body.error_description ?? body.msg ?? body.message ?? body.error ?? detail
    } catch {
      // A response without JSON still carries its status.
    }
    throw new Error(detail)
  }

  /** A session, with the account read out of the access token itself. */
  private sessionOf(accessToken: string, refreshToken: string, expiresIn: number): SyncSession {
    const account = accountOf(accessToken)
    return {
      accessToken,
      refreshToken,
      expiresAt: Date.now() + expiresIn * 1000,
      userId: account.userId,
      email: account.email,
    }
  }
}

/** The signed-in account, read from an access token's payload. */
export function accountOf(accessToken: string): { userId: string; email: string | null } {
  const payload = accessToken.split(".")[1]
  if (!payload) throw new Error("The sign-in token is malformed")
  let claims: { sub?: string; email?: string }
  try {
    claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as typeof claims
  } catch (error) {
    throw new Error("The sign-in token is malformed", { cause: error })
  }
  if (!claims.sub) throw new Error("The sign-in token names no account")
  return { userId: claims.sub, email: claims.email ?? null }
}
