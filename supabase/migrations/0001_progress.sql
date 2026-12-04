-- Cross-device progress for one reader.
-- Run this once in the Supabase project's SQL editor, then sign in from the
-- reader menu's Account card with the project URL and its anon (public) key.
--
-- Every row is owned by the signed-in user and row-level security allows only
-- that user to read or write it. Saved things are one row each rather than one
-- blob per store, so two devices learning different ranges never overwrite
-- each other; a delete is a tombstone so it can travel to another device.

create table if not exists public.progress_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bookmark', 'word-bookmark', 'mark')),
  key text not null,
  payload jsonb not null default '{}'::jsonb,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, key)
);

create table if not exists public.progress_plans (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  log jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.progress_recordings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  path text not null,
  duration_ms integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.progress_items enable row level security;
alter table public.progress_plans enable row level security;
alter table public.progress_recordings enable row level security;

drop policy if exists "own items" on public.progress_items;
drop policy if exists "own plan" on public.progress_plans;
drop policy if exists "own recordings" on public.progress_recordings;

create policy "own items" on public.progress_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own plan" on public.progress_plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own recordings" on public.progress_recordings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- The row policies above decide which rows a reader may touch; these grants
-- decide whether the signed-in role may use the table at all. A table created
-- from the SQL editor has neither, so without them PostgREST answers
-- "permission denied for table progress_items" before any row is considered.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.progress_items to authenticated;
grant select, insert, update, delete on public.progress_plans to authenticated;
grant select, insert, update, delete on public.progress_recordings to authenticated;
grant all on public.progress_items to service_role;
grant all on public.progress_plans to service_role;
grant all on public.progress_recordings to service_role;

-- A private bucket for the reader's own recitations: each file lives under the
-- reader's id and only that reader may read or write it.
insert into storage.buckets (id, name, public)
  values ('recordings', 'recordings', false)
  on conflict (id) do nothing;

drop policy if exists "own recording files" on storage.objects;

create policy "own recording files" on storage.objects
  for all using (
    bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'recordings' and (storage.foldername(name))[1] = auth.uid()::text
  );
