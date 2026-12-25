# PitchMate Cricket Workflow V3 — Database Migration Guide

## Current Migration State
- Existing migrations `0001` through `0021` remain **completely untouched** and were verified end-to-end in isolated PGlite via `backend/src/v21.test.ts` (part of `npm test`).
- Next unused migration number: **`0022`**.
- **No production migrations were applied during V3 implementation.**

## Forward-Compatible Additive Fields (Not Yet Migrated in Live SQL)
The following fields were intentionally implemented as **optional** on repository interfaces so existing `0001`–`0021` schemas stay 100% compatible without breaking production:
1. **Matches (`matches` table):** `handover_log jsonb`, `pending_transfer jsonb` (for persisting Phase 6 authority audit history and pending transfer offers across backend cold restarts).
2. **Registered Teams (`cricket_teams` table):** `vice_captain_id uuid`, `short_name text`, `manager_ids uuid[]` (for persisting Phase 7 vice-captain, short name, and delegated managers).

## Safe Rollout Procedure (When Approved)
1. Take a Supabase PostgreSQL backup / snapshot before running any migration.
2. Author additive migration `0022_v3_authority_and_team_roles.sql` using `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
3. Test `0001`–`0022` in isolated PGlite and staging Supabase before production.
4. Deploy backend code compatible with both old and new schemas.
5. Apply `0022` to production only after explicit manual approval.

## Rollback Strategy
Because all planned changes are strictly additive nullable columns:
- Rolling back backend code requires **no destructive SQL**.
- Columns may remain safely unused until a follow-up maintenance window.
