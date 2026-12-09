-- MoveMentor online database (Phase 6). Run once in Supabase: SQL Editor, New query, paste, Run.
-- Each person can read and write only their own rows (row-level security).

-- Saved progress: one row per person, the whole app state as JSON. The app merges devices itself.
create table if not exists public.progress (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.progress enable row level security;
drop policy if exists "own progress" on public.progress;
create policy "own progress" on public.progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Phone reminders: one row per device that turned them on.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users on delete cascade,
  sub jsonb not null,               -- the browser's push subscription
  daily boolean not null default false,
  warn boolean not null default false,
  remind_at text not null default '18:00',  -- HH:MM, local time
  tz text not null default 'UTC',           -- e.g. Europe/London
  streak integer not null default 0,
  last_trained date,                -- last local day that counted for the streak
  last_sent jsonb not null default '{}'::jsonb,  -- {"daily": "YYYY-MM-DD", "warn": "YYYY-MM-DD"}
  updated_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "own push subs" on public.push_subs;
create policy "own push subs" on public.push_subs
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Table access for signed-in people (newer projects may not expose new tables automatically).
-- Row-level security above still limits each person to their own rows. Signed-out visitors get nothing.
grant select, insert, update, delete on public.progress, public.push_subs to authenticated;
grant select, insert, update, delete on public.progress, public.push_subs to service_role;
revoke all on public.progress, public.push_subs from anon;
