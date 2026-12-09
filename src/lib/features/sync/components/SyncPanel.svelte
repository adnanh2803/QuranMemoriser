<!--
  The account panel: connect a Supabase project, sign in, and exchange the
  reader's progress with their other devices.

  Progress is still read offline from this device; the account only decides
  whether it also travels. It sits in the reader menu beside the memorisation
  card, so nothing is added to the sheet itself.
-->
<script lang="ts">
import type { SyncEngine } from "../model/sync.svelte"

interface Props {
  /** Whether the panel is on screen. */
  open: boolean
  sync: SyncEngine
  onClose: () => void
}

let { open, sync, onClose }: Props = $props()

const auth = $derived(sync.auth)
let projectUrl = $state("")
let anonKey = $state("")
let email = $state("")
let linkSent = $state(false)
let signedOut = $state(false)

const error = $derived(auth.error ?? sync.error)
const busy = $derived(auth.busy || sync.state === "syncing")
const googleCallback = $derived(auth.googleCallback)

// Google is enabled in the dashboard, not in the app, so the panel asks again
// each time it opens rather than keeping the answer it got at start-up.
$effect(() => {
  if (open && auth.configured) void auth.refreshProviders()
})

const fieldClass =
  "w-full rounded-xl border border-hairline bg-bg px-3 py-2 text-sm text-ink placeholder:text-ink-muted/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
const buttonClass =
  "inline-flex min-h-10 items-center justify-center rounded-xl bg-accent px-4 text-sm font-semibold text-white transition hover:opacity-90 active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
const quietClass =
  "inline-flex min-h-10 items-center justify-center rounded-xl border border-hairline px-4 text-sm font-medium text-ink-muted transition hover:bg-accent-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"

function onKeydown(event: KeyboardEvent): void {
  if (!open) return
  if (event.key === "Escape") {
    event.preventDefault()
    onClose()
  }
}

async function connect(): Promise<void> {
  await auth.connect(projectUrl, anonKey)
  if (auth.configured) {
    projectUrl = ""
    anonKey = ""
  }
}

async function sendLink(): Promise<void> {
  linkSent = false
  await auth.sendMagicLink(email)
  linkSent = auth.error === null
}

async function signOut(): Promise<void> {
  await auth.signOut()
  signedOut = true
}

async function syncNow(): Promise<void> {
  await sync.syncNow(true)
}

function google(): void {
  auth.signInWithGoogle()
}

function disconnect(): void {
  auth.disconnect()
  linkSent = false
  signedOut = false
}
</script>

<svelte:window onkeydown={onKeydown} />

{#if open}
  <div class="pointer-events-auto fixed inset-0 z-50 bg-transparent text-ink" role="dialog" aria-modal="true" aria-label="Account and sync">
  <div class="absolute inset-0 bg-page" aria-hidden="true"></div>
  <div class="relative flex h-full flex-col">
    <header class="border-b border-hairline px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-4">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold tracking-tight">Account and sync</h2>
          <p class="mt-0.5 text-xs text-ink-muted">
            Progress is saved on this device; sign in to keep it across your devices too
          </p>
        </div>
        <button
          class="rounded-lg p-2 text-ink-muted transition hover:bg-accent-soft hover:text-accent"
          onclick={onClose}
          aria-label="Close account and sync"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </header>

    <div class="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
      {#if error}
        <p class="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800" role="alert">
          {error}
        </p>
        {#if error.includes("permission denied") || error.includes("row-level security")}
          <p class="text-[11px] leading-relaxed text-ink-muted">
            Run <span class="font-mono">supabase/migrations/0001_progress.sql</span> again in the
            project's SQL editor: its grants and row rules are what let your account reach the
            tables.
          </p>
        {/if}
      {/if}

      {#if !auth.configured}
        <section class="space-y-2 rounded-2xl border border-hairline bg-bg px-3 py-3">
          <h3 class="text-sm font-semibold">Connect a Supabase project</h3>
          <p class="text-xs leading-relaxed text-ink-muted">
            Create a project at supabase.com, run the SQL in
            <span class="font-mono text-[11px]">supabase/migrations/0001_progress.sql</span>
            there, then paste the project URL and its <span class="font-semibold text-ink">anon
              public</span> key from Settings → API. Both stay on this device.
          </p>
          <input
            class={fieldClass}
            type="url"
            inputmode="url"
            autocapitalize="off"
            spellcheck="false"
            placeholder="https://your-project.supabase.co"
            aria-label="Supabase project URL"
            bind:value={projectUrl}
          />
          <textarea
            class="{fieldClass} h-20 font-mono text-[11px]"
            autocapitalize="off"
            spellcheck="false"
            placeholder="anon public key"
            aria-label="Supabase anon key"
            bind:value={anonKey}
          ></textarea>
          <button
            type="button"
            class={buttonClass}
            disabled={busy || projectUrl === "" || anonKey === ""}
            onclick={connect}
          >
            Connect
          </button>
        </section>
      {:else if !auth.signedIn}
        <section class="space-y-2 rounded-2xl border border-hairline bg-bg px-3 py-3">
          <h3 class="text-sm font-semibold">Sign in</h3>
          <p class="text-xs leading-relaxed text-ink-muted">
            A magic link is emailed to you and opens this app signed in; Google
            works the same way.
          </p>
          <input
            class={fieldClass}
            type="email"
            inputmode="email"
            autocapitalize="off"
            spellcheck="false"
            placeholder="you@example.com"
            aria-label="Email address"
            bind:value={email}
          />
          <button
            type="button"
            class={buttonClass}
            disabled={busy || email === ""}
            onclick={sendLink}
          >
            Email me a magic link
          </button>
          {#if auth.googleEnabled === true}
            <button type="button" class={quietClass} disabled={busy} onclick={google}>
              Sign in with Google
            </button>
          {:else if auth.googleEnabled === false}
            <p class="text-[11px] leading-relaxed text-ink-muted">
              Google is turned off for this project. In Google Cloud, add
              <span class="break-all font-mono text-[10px]">{googleCallback}</span>
              as an authorized redirect URI, then paste the client ID and secret
              into Supabase under Authentication → Sign In / Providers → Google,
              and enable it there. Allow
              <span class="break-all font-mono text-[10px]">{auth.appUrl}</span>
              under Authentication → URL Configuration, then reopen this panel for the button.
            </p>
          {/if}
          {#if linkSent}
            <p class="text-xs text-accent" role="status">
              Check your email — the link signs this device in.
            </p>
          {/if}
          {#if !auth.builtIn}
            <button type="button" class="text-xs text-ink-muted underline" onclick={disconnect}>
              Use a different project
            </button>
          {/if}
        </section>
      {:else}
        <section class="space-y-2 rounded-2xl border border-hairline bg-bg px-3 py-3">
          <h3 class="text-sm font-semibold">Signed in</h3>
          <p class="text-xs text-ink-muted">{auth.email ?? "Your account"}</p>
          <p class="text-xs text-ink-muted">
            {#if sync.lastSyncAt}
              Last synced {new Date(sync.lastSyncAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            {:else}
              Not synced yet
            {/if}
          </p>
          <button type="button" class={buttonClass} disabled={busy} onclick={syncNow}>
            {sync.state === "syncing" ? "Syncing…" : "Sync now"}
          </button>
          <label class="flex items-center justify-between gap-3 rounded-xl border border-hairline px-3 py-2">
            <span class="min-w-0 flex-1">
              <span class="block text-sm font-medium">Sync changes automatically</span>
              <span class="block text-xs text-ink-muted">
                Progress is pushed once it settles, and pulled when the app wakes
              </span>
            </span>
            <input
              type="checkbox"
              class="h-5 w-5 shrink-0 accent-[var(--color-accent)]"
              checked={sync.auto}
              aria-label="Sync changes automatically"
              onchange={(event) => sync.setAuto(event.currentTarget.checked)}
            />
          </label>
          <button type="button" class={quietClass} onclick={signOut}>
            {signedOut ? "Signed out" : "Sign out"}
          </button>
        </section>
      {/if}

      <p class="px-1 text-[11px] leading-relaxed text-ink-muted">
        Only saved bookmarks, learned ranges with their review dates, the plan and
        your own recitations are exchanged. Reading and selection keep working
        offline, and nothing is uploaded while you are signed out.
      </p>
    </div>
  </div>
  </div>
{/if}
