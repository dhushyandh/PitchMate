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

## Capacity migration and release gates

Apply 0016 then 0017 only to isolated staging for validation. Migration 0017 replaces fixture RPC definitions for expanded draws. Verify service permissions, concurrent edits and registration finalization before considering a release. A rollback to older definitions may strand large draws. Inventory affected tournaments and test restoration on a copy first. Preserve all six tables and user data during application rollback.

See [the verification record](IMPLEMENTATION_STATUS.md) for remaining device, integration and load checks. The recovery profile is an internal diagnostic build. Keep it separate from preview and production releases.
