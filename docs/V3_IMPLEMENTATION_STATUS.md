# PitchMate Cricket Workflow V3 — Implementation Status (19 Phases)

Branch: `feat/tournament-workflow-v3`  
Base Commit: `4db2607`

| Phase | Title | Status | Dependencies | Notes |
| --- | --- | --- | --- | --- |
| 1 | Repository audit & V3 baseline docs | **Done** | None | Docs written; baseline tests green (68/68 shared, 64/64 backend + 1 skipped). |
| 2 | Centralized account capability & connectivity layer | **Done** | Phase 1 | `shared/auth/capabilities.ts`, `frontend/src/lib/capabilities.tsx`, cache isolation in `cloud.tsx`, `CapabilityProvider` in `_layout.tsx`; 5/5 unit tests, FE/BE typecheck & lint passing. |
| 3 | Reconstruct Home & navigation with capabilities | **Done** | Phase 2 | `frontend/src/components/HomeCards.tsx` + reconstructed `(tabs)/index.tsx` using `useCapabilities()`; preserves floating pill navbar, zero duplicate Profile button, offline/online adapted Home. FE `typecheck` & `lint` passing; web export verified. |
| 4 | Reconstruct Matches, Join Match & browser-free QR invites | **Done** | Phase 3 | `shared/cricket/invite-qr.ts` (+ `invite-qr.test.ts`), capability-driven `(tabs)/matches.tsx`, `join.tsx` paste/v1-QR parsing, `shared/[id].tsx` browser URL share removed. Shared tests 8/8, backend `collaboration.test.ts` 11/11, FE/BE `typecheck` & FE `lint` passing. |
| 5 | Native in-app cricket spectator experience | **Implemented** | Phase 4   | Shared tab with owner opt-in, authenticated live scorecards and automatic removal after play. |
| 6 | Representative & scoring authority management | **Done** | Phase 5 | Server-authoritative epoch/CAS handover endpoints (`request`, `transfer`, `respond`, `takeover`, `leave`, `replace`, `invitations/revoke`), handover audit log, preserved outbox conflict review in `shared/[id].tsx`, `AuthoritySheet.tsx`. Backend `authority.test.ts` + `collaboration.test.ts` 14/14, FE/BE `typecheck` & FE `lint` passing. |
| 7 | Registered vs local team management & roles | **Done** | Phase 6 | Batting/bowling role ordering fixed in `shared/cricket/order.ts` (`roles.test.ts` 1/1), `VC` badge in `SquadRoles.tsx`, `vice-captain`/`transfer-owner`/`stats` APIs & `club-team.tsx`, capability-gated `teams.tsx`, `team-management.test.ts` + `cricket.test.ts` + `squad-roles.test.ts` (8/8), FE/BE `typecheck` & FE `lint` passing. |
| 8 | Five-step resumable tournament creation wizard | **Done** | Phase 7 | Extended durable `TournamentDraft` in `local-data.ts` and upgraded `tournaments/create.tsx` (Details w/ organizer/description/dates/timeZone, 7 executable formats w/ match estimates, engine-supported rules & tie/rain policy, public-only registration settings w/ capacity/squad size/dates/points, review & publish). Shared `v2.test.ts` 11/11, FE `typecheck` & `lint` passing. |
| 9 | Native tournament discovery & public detail hub | **Done** | Phase 8 | Capability-gated `tournaments/discover.tsx` (`Discover`, `Following`, `My tournaments`, `Registrations` w/ search, status/format/overs filters, persistent Follow/Unfollow, pagination), new in-app `tournaments/public.tsx` (7 tabs: Overview, Teams, Matches, Standings, Stats, Updates, Awards), capability-gated `tournaments/index.tsx`. FE `typecheck` & `lint` passing. |
| 10 | In-app tournament registration workflow | **Done** | Phase 9 | Extended `control.ts`/`service.ts`/`routes.ts` with 7 application states (`pending`, `approved`, `rejected`, `changes-requested`, `waitlisted`, `withdrawn`, `disqualified`), versioned squad snapshots (`snapshotVersion`), `request-changes`, `waitlist`, and `applications/withdraw`. Upgraded `Entry` UI in `tournaments/discover.tsx` w/ captain/WK XI guard, status pills, resubmit, and withdraw. Backend `registration.test.ts` + `live-tournament.test.ts` (11/11), FE/BE `typecheck` & FE `lint` passing. |
| 11 | Registration management dashboard | **Done** | Phase 10 | Upgraded `tournaments/manage.tsx` with summary counts (total, pending, approved, waitlisted, changes, rejected, remaining capacity, deadline), status filter chips, `approve`/`promote`/`request-changes`/`waitlist`/`reject` (or remove approved) actions, pre-flight close summary & pending/min-team guards, and activity log. FE `typecheck` & `lint` passing. |
| 12 | Role-aware tournament dashboard & 7-section settings | **Done** | Phase 11 | Reconstructed `tournaments/online.tsx` with scrollable primary tabs (`Overview`, `Matches`, `Table`, `Teams`, `Stats`, `More`) + Management Hub, and built organized 7-section `tournaments/settings-v3.tsx` (General, Registration, Rules w/ structural lock, Scheduling, Roles, Notifications, Danger zone w/ impact summaries & confirmation). FE `typecheck` & `lint` passing. |
| 13 | Fixture scheduling modes & views | **Implemented** | Phase 12   | Custom opening draw, format-aware later rounds, fixture locks and revision checks. |
| 14 | Tournament match-day management & scoped scorer flow | **Done** | Phase 13 | Browser-free fixture scorer invite text & unsynced-balls disclosure on revoke in `tournaments/online-fixture.tsx`; added `backend/src/fixture-matchday.test.ts` verifying single-use fixture-scoped invites, zero admin bleed, idempotent start, and immediate revoke. Backend 1/1, FE `typecheck` & `lint` passing. |
| 15 | Tournament discipline & exception management engine | **Done** | Phase 14 | `discipline.ts` + `control.ts` + `manage.tsx` live preview & reinstate; Policy A (`preserve-and-walkover`) vs Policy B (`exclude-from-standings`) enforced in `shared/tournament/index.ts` and verified by mandatory regression test (`discipline.test.ts` 3/3). |
| 16 | Progression, standings, NRR & qualification | **Done** | Phase 15 | Consolidated `shared/tournament/nrr.ts` (`calculateNRR`) directly into `rowsFor()` in `shared/tournament/index.ts`; all 7 formats & legal-ball NRR verified. |
| 17 | Career stats, SVG analytics, comparison & awards | **Implemented** | Phase 16  | Full local history, verified history in pages of 100, chart navigation and searchable local comparison. |
| 18 | In-app notifications & offline reliability | **Implemented** | Phase 17   | Seven notification categories, last 100 cached per account, offline read queue replayed on inbox focus or reconnection while open. |
| 19 | Final integration and release | **Device QA pending** | Phase 18 | Local checks passed. Staging and physical-device verification remain open. |

## Verification and rollout

Local checks passed for 75 backend tests with Redis and 143 shared, migration and frontend tests. The database test uses PGlite with mocked Supabase identity. No hosted migration was applied.

Apply missing migrations in order through 0024 on staging first. Deploy compatible backend code before enabling the client. Existing standalone matches remain unlisted.

1. On two signed-in devices, list a live shared game from the QR sheet. Check viewer access, remove it and finish play. Confirm the viewer cannot score.
2. In Organizer, customize the opening draw, confirm new opponents, lock a fixture and retry with a stale revision. Check a bye and a double round-robin leg.
3. In Career, browse older innings with more than ten completed matches, switch accounts and compare local players.
4. Open the inbox, go offline, mark items read, reopen and reconnect. Check that new messages remain unread and account changes isolate cached items.

No background push delivery is implied. The inbox reconciles when opened and while focused on reconnect. Live shared scores refresh by polling. Physical device QA, hosted database policies and load under production traffic remain unverified.
