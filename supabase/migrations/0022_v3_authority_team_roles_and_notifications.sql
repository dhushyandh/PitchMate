-- Migration 0022: Additive V3 columns for scoring authority handovers,
-- team roles (vice_captain_id, short_name, manager_ids), and account-scoped notifications.
-- Strictly additive & backward-compatible with migrations 0001-0021.

alter table if exists public.matches
  add column if not exists handover_log jsonb not null default '[]'::jsonb,
  add column if not exists pending_transfer jsonb;

alter table if exists public.cricket_teams
  add column if not exists vice_captain_id uuid references auth.users(id) on delete set null,
  add column if not exists short_name text,
  add column if not exists manager_ids uuid[] not null default '{}'::uuid[];

create table if not exists public.tournament_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dedupe_key text not null,
  category text not null check (category in ('team','registration','fixture','scoring','announcement','discipline','award')),
  title text not null,
  body text not null,
  route text,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create index if not exists tournament_notifications_user_created_idx
  on public.tournament_notifications (user_id, created_at desc);

create index if not exists tournament_notifications_user_unread_idx
  on public.tournament_notifications (user_id, read)
  where read = false;

alter table public.tournament_notifications enable row level security;

drop policy if exists "users_read_own_notifications" on public.tournament_notifications;
create policy "users_read_own_notifications"
  on public.tournament_notifications
  for select
  using (auth.uid() = user_id);

drop policy if exists "users_update_own_notifications" on public.tournament_notifications;
create policy "users_update_own_notifications"
  on public.tournament_notifications
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Performance index for discovering live/public tournament fixtures
create index if not exists live_tournaments_public_discover_idx
  on public.live_tournaments (published, created_at desc, id)
  where published = true;
