# Migration, Rollback & Production Readiness

## Applying Migration `0016_tournament_management_v2.sql`
> **Do not run against production without staging validation and explicit approval.**

The migration is **100% additive**: it creates six new tables (`tournament_venues`, `tournament_members`, `tournament_followers`, `tournament_awards`, `tournament_announcements`, `tournament_activity_logs`) and one partial index (`idx_live_tournaments_public_recent` on `(published, created_at desc)`). Zero existing rows or tables are dropped or mutated.

Verified locally in PGlite via:
```powershell
cd backend
node --experimental-strip-types --test src/v21.test.ts
```

## Rollback Procedure
Because `0016` is purely additive, rolling back application code does not require dropping tables. If a complete schema rollback is ever needed on staging:
```sql
drop index if exists public.idx_live_tournaments_public_recent;
drop table if exists public.tournament_activity_logs;
drop table if exists public.tournament_announcements;
drop table if exists public.tournament_awards;
drop table if exists public.tournament_followers;
drop table if exists public.tournament_members;
drop table if exists public.tournament_venues;
```

## Production Readiness Notes
- **Implemented & Verified:** Shared lifecycle state machine, RBAC matrix, format catalog & presets, interval-based multi-ground scheduler & conflict detector, transparent awards engine, additive migration `0016` (PGlite verified), V2 backend preview routes, upgraded Tournament Home, Dashboard `NextActionCard`, and Awards screen.
- **Honest Remaining Work Before Full Enterprise Launch:**
  - Persist `tournament_venues`, `tournament_members`, `tournament_awards`, `tournament_announcements`, and `tournament_followers` end-to-end via authenticated CRUD endpoints (schema is ready in `0016`).
  - Double round-robin and group-stage runtime execution inside `generateFixtures()` / `tournamentView()` (metadata & estimates are ready in `formats.ts`).
  - Real staging load tests against PostgreSQL + Redis for 50 simultaneous matches / 5,000 spectators (synthetic unit checks do not replace staging load testing).
