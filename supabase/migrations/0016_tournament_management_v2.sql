-- PitchMate Tournament Management V2 (additive, backward-compatible migration)
-- Preserves all existing live_tournaments, fixtures, matches, teams, and user data.
-- Do NOT run automatically against production without staging validation and approval.

-- 1. Tournament venues / grounds for interval-based multi-ground scheduling
create table if not exists public.tournament_venues (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.live_tournaments(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  location text not null default '' check (char_length(location) <= 200),
  timezone text not null default 'Asia/Kolkata' check (char_length(timezone) between 1 and 64),
  open_minutes integer not null default 480 check (open_minutes between 0 and 1439),
  close_minutes integer not null default 1320 check (close_minutes between 1 and 1440 and close_minutes > open_minutes),
  unavailable_dates jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_tournament_venues_tournament on public.tournament_venues(tournament_id);

-- 2. Role-based tournament members (OWNER, ADMIN, SCORER, UMPIRE, TEAM_MANAGER, PLAYER, VIEWER)
create table if not exists public.tournament_members (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.live_tournaments(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('OWNER','ADMIN','SCORER','UMPIRE','TEAM_MANAGER','PLAYER','VIEWER')),
  invited_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, user_id)
);
create index if not exists idx_tournament_members_user on public.tournament_members(user_id, tournament_id);

-- 3. Tournament followers for Discover / Following tabs
create table if not exists public.tournament_followers (
  tournament_id uuid not null references public.live_tournaments(id) on delete cascade,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);
create index if not exists idx_tournament_followers_user on public.tournament_followers(user_id, created_at desc);

-- 4. Confirmed & overridden tournament awards (audit-preserving)
create table if not exists public.tournament_awards (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.live_tournaments(id) on delete cascade,
  award_id text not null check (char_length(btrim(award_id)) between 1 and 64),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  player_key text not null check (char_length(player_key) <= 250),
  player_name text not null check (char_length(btrim(player_name)) between 1 and 120),
  team_name text not null check (char_length(btrim(team_name)) between 1 and 120),
  value_label text not null check (char_length(value_label) <= 80),
  is_override boolean not null default false,
  reason text not null default '' check (char_length(reason) <= 300),
  confirmed_by uuid not null,
  confirmed_at timestamptz not null default now(),
  unique (tournament_id, award_id)
);
create index if not exists idx_tournament_awards_tournament on public.tournament_awards(tournament_id);

-- 5. Public & participant announcements
create table if not exists public.tournament_announcements (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.live_tournaments(id) on delete cascade,
  author_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  visibility text not null default 'public' check (visibility in ('public','participants','organizers')),
  created_at timestamptz not null default now()
);
create index if not exists idx_tournament_announcements_feed on public.tournament_announcements(tournament_id, created_at desc);

-- 6. Immutable administrative activity logs for V2 lifecycle & RBAC auditing
create table if not exists public.tournament_activity_logs (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.live_tournaments(id) on delete cascade,
  actor_id uuid,
  action text not null check (char_length(btrim(action)) between 1 and 120),
  reason text not null default '' check (char_length(reason) <= 300),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_tournament_activity_feed on public.tournament_activity_logs(tournament_id, created_at desc);

-- 7. Discovery / status composite index on existing live_tournaments (safe if absent on fresh check)
create index if not exists idx_live_tournaments_public_recent on public.live_tournaments(published, created_at desc)
  where published = true;

-- Enable RLS on all new V2 tables and restrict direct client access.
-- Backend service_role enforces RBAC, visibility allowlists, and lifecycle rules.
alter table public.tournament_venues enable row level security;
alter table public.tournament_members enable row level security;
alter table public.tournament_followers enable row level security;
alter table public.tournament_awards enable row level security;
alter table public.tournament_announcements enable row level security;
alter table public.tournament_activity_logs enable row level security;

revoke all on table public.tournament_venues from public, anon, authenticated;
revoke all on table public.tournament_members from public, anon, authenticated;
revoke all on table public.tournament_followers from public, anon, authenticated;
revoke all on table public.tournament_awards from public, anon, authenticated;
revoke all on table public.tournament_announcements from public, anon, authenticated;
revoke all on table public.tournament_activity_logs from public, anon, authenticated;

grant select, insert, update, delete on table public.tournament_venues to service_role;
grant select, insert, update, delete on table public.tournament_members to service_role;
grant select, insert, update, delete on table public.tournament_followers to service_role;
grant select, insert, update, delete on table public.tournament_awards to service_role;
grant select, insert, update, delete on table public.tournament_announcements to service_role;
grant select, insert, update, delete on table public.tournament_activity_logs to service_role;
