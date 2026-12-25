# PitchMate Cricket Workflow V3 — Test Plan & Baseline Results

## Baseline Automated Test Results (2026-12-25, commit `4db2607`)

| Suite | Command | Result | Duration |
| --- | --- | --- | --- |
| Shared domain tests | `node --experimental-strip-types --test shared/scoring-engine/*.test.ts shared/tournament/*.test.ts` | **68 passed, 0 failed** | 729 ms |
| Backend typecheck | `cd backend && npm run typecheck` | **Passed** | — |
| Backend tests (incl. PGlite `0001`–`0021`) | `cd backend && npm test` | **64 passed, 0 failed, 1 skipped** (optional Redis) | 5,515 ms |
| Frontend typecheck | `cd frontend && npm run typecheck` | **Passed** | — |
| Frontend lint | `cd frontend && npm run lint` | **Passed** (0 errors, 0 warnings) | 14 s |

## Phase 2 Test Matrix (Account Capabilities & Connectivity)
- `LOCAL_GUEST` permits local match creation, offline scoring, local matches, local teams, local profile/stats, settings/support/legal.
- `LOCAL_GUEST` denies cloud backup, registered teams, shared matches, live watch, tournament discovery, tournament registration, online tournament management, scorer invitations, follow tournaments.
- `AUTHENTICATED_ONLINE` permits all local + online capabilities.
- `AUTHENTICATED_OFFLINE` preserves all local capabilities + ongoing offline scoring, never forces sign-out, blocks fresh online discovery/registration/sync writes until connectivity returns.
- State transitions: cold start guest, guest → Google sign-in, authenticated online → offline → online reconnect, session expiry → guest (preserving local records), account A → account B switch (clearing private in-memory viewer/account caches).

## Ongoing Verification Requirements
- Never modify production data during testing.
- Run affected shared, backend, and frontend checks before committing each phase.
- Screen captures for UI phases will cover Light and Dark themes across 320/360/390/430px viewports where tooling allows.
