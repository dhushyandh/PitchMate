-- For busy tables prebuild these same indexes concurrently, outside a transaction.
-- Existing active scorer index excludes completed matches. Preserve it for scoring.
create index if not exists pm_matches_active on public.matches(active_scorer_id);
create index if not exists pm_matches_previous on public.matches(previous_scorer_id);
create index if not exists pm_team_owner on public.cricket_teams(owner_id);
create index if not exists pm_match_actor on public.match_events(actor_id);
create index if not exists pm_match_revoker on public.match_events(revoked_by);
create index if not exists pm_fixture_actor on public.live_fixture_events(actor_id);
create index if not exists pm_fixture_revoker on public.live_fixture_events(revoked_by);
create index if not exists pm_performance_match on public.player_match_performances(match_id);
-- Captain and keeper references already probe a unique team id.
-- live_tournament_fixtures_scorer_idx covers every non-null scorer reference.
