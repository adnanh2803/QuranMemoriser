/**
 * Signing in over the project's GoTrue endpoints. The project URL is typed by
 * hand in the panel, so a trailing slash must not double up and the Google
 * button's redirect must come back to this app.
 */
import { describe, expect, it } from "vitest"
import { accountOf, SupabaseRest } from "../../src/lib/features/sync/data/supabase-rest"
import type { SyncSettings } from "../../src/lib/features/sync/data/sync-storage"

const SETTINGS: SyncSettings = {
  url: "https://reader.supabase.co/",
  anonKey: "anon-key-the-project-publishes",
}

function client(body: unknown = {}, status = 200): { rest: SupabaseRest; urls: string[] } {
  const urls: string[] = []
  const request = async (url: string): Promise<Response> => {
    urls.push(url)
    return new Response(JSON.stringify(body), { status })
  }
  return { rest: new SupabaseRest(SETTINGS, request), urls }
}

function accessToken(claims: Record<string, string>): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url")
  return `header.${payload}.signature`
}

describe("signing in", () => {
  it("sends Google's sign-in back to this app", () => {
    const { rest } = client()
    const url = new URL(rest.signInWithProvider("google", "https://reader.example/app"))

    expect(url.origin).toBe("https://reader.supabase.co")
    expect(url.pathname).toBe("/auth/v1/authorize")
    expect(url.searchParams.get("provider")).toBe("google")
    expect(url.searchParams.get("redirect_to")).toBe("https://reader.example/app")
  })

  it("reads the providers the project enabled", async () => {
    const { rest, urls } = client({ external: { google: true } })

    await expect(rest.providers()).resolves.toEqual({ google: true })
    expect(urls[0]).toBe("https://reader.supabase.co/auth/v1/settings")
  })

  it("offers no Google when the settings cannot be read", async () => {
    const { rest } = client({ error: "not found" }, 404)

    await expect(rest.providers()).resolves.toBeNull()
  })

  it("keeps the account out of the access token", () => {
    expect(accountOf(accessToken({ sub: "6a2f", email: "reader@example.com" }))).toEqual({
      userId: "6a2f",
      email: "reader@example.com",
    })
  })

  it("rejects a token that names no account", () => {
    expect(() => accountOf(accessToken({ email: "reader@example.com" }))).toThrow(/no account/)
  })
})
