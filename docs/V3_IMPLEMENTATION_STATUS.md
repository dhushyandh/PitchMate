# PitchMate Cricket Workflow V3 — Implementation Status (19 Phases)

Branch: `feat/tournament-workflow-v3`  
Original V3 base commit `4db2607`

## Release decision · 26 December 2026

**Hold the release.** Phases 1–18 have implementations. Phase 19 still needs staging and physical-device verification. Render reported `7137e29` live during the review. The changes below are based on that revision and have only been tested locally.

### Tournament access and navigation

| Person | Expected behavior |
| --- | --- |
| Creator | Open **Mine → Created by me** to review applications, schedule fixtures, manage officials, or open the public view. Only the account in `live_tournaments.owner_id` has organizer privileges. |
| Assigned scorer | Open **Mine → Scoring assignments** to see assigned fixtures. Starting and scoring require the current fixture assignment and a playable match. Use public details for the full event. |
| Other signed-in account, including a legacy admin | View published tournaments, follow, and apply for a team if eligible. Membership alone grants no management tools. Direct links must enforce the same restriction. |
| On-device user | Each account has its own drafts. Another account's local event and scorecards are read-only. The backup must skip events and linked matches belonging to another user. |

The device has one shared guest identity. Older records with a synchronized backup use its owner. Older records with no reliable account association stay with the guest identity. The app cannot verify which person originally used that guest profile. To move one guest event, start sign-in from its tools and confirm the account within five minutes. Publishing requires a separate confirmation.

### Tournament and shared scoring follow-up

Team owners can submit the whole registered roster with one tap. The app validates 11 players through the configured cap of up to 15, ensures the captain and keeper start, and preserves the approval step. Public details list approved team names during registration. Discover groups filters behind a single control. Shared scoring shows the batting and bowling table before routine connection details.

Four focused registration tests passed, including the public approval list and squad ordering. Both TypeScript checks and lint for the affected frontend files passed. The previous browser and bundle checks predate these follow-up changes. Verify the shared scoring layout and registration on a phone before release.

### Evidence and remaining checks

- Local checks passed for 76 backend tests with Redis and 150 frontend, shared and migration tests. Both TypeScript checks and frontend lint passed. Both production dependency audits returned zero known vulnerabilities.
- Web and Android bundle exports passed with test settings. Metro warned that Expo Router fell back to file-based resolution for `router-store`. Check routing on a signed build.
- 33 browser checks used a 360 × 790 viewport, simulated sessions and fixture data. They covered creator, scorer, viewer, legacy admin and guest access, restricted links, registration navigation, filters, and confirming or declining a guest link. Real Google sign-in and physical devices remain untested.
- Before release, verify the staging database and policies through migration `0024`, run the two-account checklist below, and exercise the spectator load target in staging. Confirm the installed app uses the intended API endpoint and test compatibility with the existing client before rollout.

## Phase progress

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

The local database test uses PGlite with mocked Supabase identity. No hosted migration was applied.

Apply missing migrations in order through 0024 on staging first. Deploy compatible backend code before enabling the client. Existing standalone matches remain unlisted.

1. Create a tournament with account A. On device B, follow it with account B, submit a team and try a saved management link. Verify only A can approve, edit fixtures, post announcements or change settings. Give B one fixture, revoke it mid-session and check that pending scores remain recoverable.
2. On one device, switch from A to B while a draft, a scorecard and a management screen are open. Reopen the app offline and online. Verify B cannot edit A's records or send them to B's backup. Test guest linking with Google, including cancellation.
3. On two signed-in devices, list a live shared game from the QR sheet. Check viewer access, remove it and finish play. Confirm the viewer cannot score.
4. In Organizer, customize the opening draw, confirm new opponents, lock a fixture and retry with a stale revision. Check a bye and a double round-robin leg.
5. In Career, browse older innings with more than ten completed matches, switch accounts and compare local players.
6. Open the inbox, go offline, mark items read, reopen and reconnect. Check that new messages remain unread and account changes isolate cached items.

No background push delivery is implied. The inbox reconciles when opened and while focused on reconnect. Live shared scores refresh by polling. Physical device QA, hosted database policies and load under production traffic remain unverified.
