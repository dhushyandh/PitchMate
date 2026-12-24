# Tournament V2 verification record

Branch `feat/tournament-management-v2`, reviewed from `14ff2e2`. Updated 24 December 2026.

## Android startup incident

The device closed after cloud sync and again offline. The exact native exception remains unknown. The branch validates cloud imports, pauses interrupted restores and isolates unreadable match histories. SQLite regression tests retain original invalid event rows while other matches remain usable. A React error boundary can pause backup on retry. These controls cannot catch an Android process kill.

The internal `recovery` EAS profile uses the existing package, disables Expo updates and Supabase initialization, and offers a SQLite snapshot before mounting the data provider. Build with the existing project and original signing key. Install only as an in-place update. Keep the previous installation if Android rejects the signature or version. Save the private database to trusted storage before continuing offline. Never post the database or credentials in an issue. Verify native sharing, cold start and scoring on the affected phone before announcing resolution.

## Evidence by workflow

| Area | Verified here | Still required |
| --- | --- | --- |
| Formats, registration and backup | API capacity and scheduled backup tests for seven formats. PGlite executes migrations through 0017. | Staging registration with real signed-in managers and concurrent approvals. |
| Scheduling and progression | Tests for two 09:00 semifinals, rest and daily limits, reserved slots and stale previews. Simulated scoring through every format including 63 matches each in the 32-team group draw and 64-team knockout. | Field testing of irregular draws and constrained multi-ground calendars. |
| Creation, brackets and stats | Chromium exercised interrupted restore, draft reload, four-team league plus semifinals, creation and bracket display in light and dark. Group tables and player comparison use competition results. | Physical device widths, accessibility, large scorecards and player comparison QA. |
| Online operations | Authenticated routes and in-memory RBAC tests including visibility, fake awards and protected roles. Mobile hub supports updates, following, role assignment by account UUID, activity, venues and award confirmation. Online fixture editor can select saved grounds. | Authenticated mobile integration against staging. Account discovery, invite acceptance, push notifications, pinned posts, full calendar sync and offline conflict reconciliation for management edits remain open. Fixture scoring still uses existing assignments. |
| Scale | Local domain tests only. | Redis multi-instance test, isolated PostgreSQL and Redis load tests with 50 matches and up to 5,000 spectators. |

## Local checks

- 97 shared and frontend tests passed. Run `node --test frontend/tests/*.test.ts shared/tournament/*.test.ts shared/scoring-engine/*.test.ts` from the repository root.
- Backend typecheck and 63 tests passed. One Redis integration test skipped.
- Frontend typecheck and lint passed. Expo exported web and Android bundles. Exports do not establish signed APK behavior.
- No main merge, OTA publication, production deployment, remote migration or live load test.
