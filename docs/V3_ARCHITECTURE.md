# PitchMate Cricket Workflow V3 — Architecture & Repository Audit

Date: 2026-12-25  
Branch: `feat/tournament-workflow-v3`  
Base Commit: `4db2607` (`Configure production Sentry and gate Android OTA publishing on matching source maps`)

## 1. Current Repository Audit Summary

### Frontend (`frontend/`, Expo SDK 58 / RN 0.88.2 / Expo Router 58)
- **Version:** `0.21.3` (`frontend/package.json`).
- **Navigation:** Expo Router file-based routes under `src/app/`:
  - Tabs: `(tabs)/index.tsx`, `(tabs)/matches.tsx`, `(tabs)/teams.tsx`, `(tabs)/profile.tsx` with custom floating pill navbar (`(tabs)/_layout.tsx`) and `TabPager`.
  - Match flows: `create-match.tsx`, `match/[id].tsx`, `shared/[id].tsx`, `join.tsx`, `viewer/[id].tsx`.
  - Teams & players: `club-team.tsx`, `team-editor.tsx`, `team-stats.tsx`, `player-editor.tsx`, `join-team.tsx`.
  - Tournaments: `tournaments/index.tsx`, `create.tsx`, `[id].tsx`, `fixture.tsx`, `schedule.tsx`, `awards.tsx`, `manage.tsx`, `discover.tsx`, `community.tsx`, `live.tsx`, `online.tsx`, `online-fixture.tsx`, `online-match.tsx`, `posters.tsx`, `join-tournament.tsx`.
  - Account & legal: `onboarding.tsx`, `settings.tsx`, `backup.tsx`, `delete-account.tsx`, `privacy.tsx`, `terms.tsx`, `support.tsx`, `help.tsx`, `about.tsx`, `data-info.tsx`, `auth-callback.tsx`.
- **Auth & Cloud (`src/lib/cloud.tsx`):** Supabase PKCE auth with chunked `SecureStore` on native, `localStorage` on web, native Google Sign-In lazy-loaded via `native-google.ts`.
- **Offline Storage (`src/lib/data.tsx`, `storage.ts`, `scoring-outbox.ts`):** Local SQLite state persisted across restarts with outbox support.
- **Monitoring:** Sentry configured for preview/production source maps (`src/lib/monitoring.ts`, `diagnostics.ts`).

### Backend (`backend/`, Node.js + Express + TypeScript)
- Modular monolith under `src/modules/` (`account`, `backups`, `health`, `matches`, `players`, `scoring`, `spectators`, `teams`, `tournaments`).
- Tournament V2 APIs (`src/modules/tournaments/v2-routes.ts`, `v2-repository.ts`) mounted at `/api/v1/tournaments` alongside legacy `/api/v1/live-tournaments`.
- Public policy webpages retained (`/privacy`, `/terms`, `/account-deletion`, `/delete-account`).
- Real-time SSE (`src/core/realtime.ts`) and optional Redis cache (`src/core/cache.ts`, `redis.ts`).

### Shared Domain (`shared/`)
- `shared/scoring-engine/` — Pure scoring state machine, undo, run-out/retirement/bowler replacement, career analytics, `Wd`/`Nb` formatting.
- `shared/tournament/` — Lifecycle state machine (`lifecycle.ts`), format limits (`limits.ts`), executable formats (`index.ts`, `formats.ts`), interval scheduler (`scheduler.ts`), awards (`awards.ts`), controls (`controls.ts`).
- `shared/cricket/` — Club/player/order/shared-match types.

### Database (`supabase/migrations/`)
- Latest migration: **`0021_guard_shared_tournament_deletion.sql`** (next available migration: **`0022`**).
- Existing migrations `0001`–`0021` are verified in PGlite via `backend/src/v21.test.ts`.

### Key Reusable Assets & Identified Technical Debt
- **Reusable:** Scoring engine, tournament V2 domain modules, `ErrorBanner`, `ScoringPromptSheet`, `PlayerCareerView`, `MatchInsights`, `TournamentLayout`, `ScheduleFields`, `CloudProvider`, `DataProvider`.
- **Technical Debt / Gaps to Address in V3:**
  1. Scattered auth checks (`if (!session) ...`) across individual screens instead of a centralized capability & connectivity layer (**addressed in Phase 2**).
  2. Browser-based cricket viewer/URL sharing links still present in UI (`viewer/[id].tsx`, `spectatorLink`).
  3. Separate `local` vs `online` tournament UI flows (`[id].tsx` vs `online.tsx`) causing duplication.
  4. Account-scoped caching guard needed so private records from Account A never flash under Account B on account switch/sign-out.
  5. Online screens for `tournament_members`, `tournament_announcements`, and `tournament_activity_logs` still need cohesive in-app UX.

## 2. Offline vs Online Feature Matrix (V3 Target)

| Feature | Local Guest | Auth Online | Auth Temp Offline |
| --- | :---: | :---: | :---: |
| Create local match | Yes | Yes | Yes |
| Score offline | Yes | Yes | Yes |
| Recent local matches | Yes | Yes | Yes |
| Local teams & squads | Yes | Yes | Yes |
| Local profile & stats | Yes | Yes | Yes |
| Settings, support, legal | Yes | Yes | Yes |
| Cloud backup & restore | No | Yes | Read local only |
| Registered teams | No | Yes | Cached read-only |
| Shared matches (create/join) | No | Yes | Ongoing offline only |
| Watch live matches | No | Yes | No |
| Tournament discovery | No | Yes | No |
| Tournament registration | No | Yes | No |
| Online tournament management | No | Yes | No |
| Scorer invitations | No | Yes | No |
| Follow tournaments | No | Yes | No |

## 3. Proposed V3 Capability Layer (Phase 2)
Centralized `AccountState` in `shared/auth/capabilities.ts` (reusable in both frontend and backend):
- `LOCAL_GUEST` — No Google session (`session === null`).
- `AUTHENTICATED_ONLINE` — Valid session + reachable network.
- `AUTHENTICATED_OFFLINE` — Valid session + temporary connectivity loss (never auto-signed-out!).

## 4. Lifecycle Summaries
- **Match lifecycle:** `setup` → `scoring` → `innings-break` → `scoring` → `completed` (with idempotent event IDs, optimistic version concurrency, and offline outbox recovery).
- **Tournament lifecycle:** `DRAFT` → `REGISTRATION_OPEN` → `REGISTRATION_CLOSED` → `FIXTURES_READY` → `SCHEDULED` → `LIVE` → `PAUSED` / `COMPLETED` / `CANCELLED` → `ARCHIVED`.

## 5. Data Ownership & Isolation
- Local SQLite data belongs to the device and is preserved across sign-in and sign-out.
- Private cloud records (shared matches, registered teams, verified profile, backups) are scoped strictly to `session.user.id` and cleared from in-memory caches on sign-out or account switch.

## 6. Database Migration & API Compatibility Strategy
- Next additive migration starts at **`0022`**. Existing `0001`–`0021` files are never modified.
- Preserve existing `/api/v1/live-tournaments` routes while unifying V3 workflows on `/api/v1/tournaments`.
