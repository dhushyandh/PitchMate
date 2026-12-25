# PitchMate Cricket Workflow V3 — Implementation Status (19 Phases)

Branch: `feat/tournament-workflow-v3`  
Base Commit: `4db2607`

| Phase | Title | Status | Dependencies | Notes |
| --- | --- | --- | --- | --- |
| 1 | Repository audit & V3 baseline docs | **Done** | None | Docs written; baseline tests green (68/68 shared, 64/64 backend + 1 skipped). |
| 2 | Centralized account capability & connectivity layer | **Done** | Phase 1 | `shared/auth/capabilities.ts`, `frontend/src/lib/capabilities.tsx`, cache isolation in `cloud.tsx`, `CapabilityProvider` in `_layout.tsx`; 5/5 unit tests, FE/BE typecheck & lint passing. |
| 3 | Reconstruct Home & navigation with capabilities | **Done** | Phase 2 | `frontend/src/components/HomeCards.tsx` + reconstructed `(tabs)/index.tsx` using `useCapabilities()`; preserves floating pill navbar, zero duplicate Profile button, offline/online adapted Home. FE `typecheck` & `lint` passing; web export verified. |
| 4 | Reconstruct Matches, Join Match & browser-free QR invites | **Done** | Phase 3 | `shared/cricket/invite-qr.ts` (+ `invite-qr.test.ts`), capability-driven `(tabs)/matches.tsx`, `join.tsx` paste/v1-QR parsing, `shared/[id].tsx` browser URL share removed. Shared tests 8/8, backend `collaboration.test.ts` 11/11, FE/BE `typecheck` & FE `lint` passing. |
| 5 | Native in-app cricket spectator experience | **Done** | Phase 4 | `shared/cricket/spectator.ts` (+ tests), `/api/v1/live-matches` routes (+ `live-spectator.test.ts`), `SpectatorBoard.tsx`, `live-matches.tsx`, `live-match.tsx`, upgraded `viewer/[id].tsx`, `recently-watched.ts`, browser cricket URL sharing removed from `discover.tsx`/`online.tsx`/`online-fixture.tsx`. Shared 12/12, backend 11/11 (live-tournament + live-spectator), FE/BE `typecheck` & FE `lint` passing. |
| 6 | Representative & scoring authority management | **Done** | Phase 5 | Server-authoritative epoch/CAS handover endpoints (`request`, `transfer`, `respond`, `takeover`, `leave`, `replace`, `invitations/revoke`), handover audit log, preserved outbox conflict review in `shared/[id].tsx`, `AuthoritySheet.tsx`. Backend `authority.test.ts` + `collaboration.test.ts` 14/14, FE/BE `typecheck` & FE `lint` passing. |
| 7 | Registered vs local team management & roles | **Done** | Phase 6 | Batting/bowling role ordering fixed in `shared/cricket/order.ts` (`roles.test.ts` 1/1), `VC` badge in `SquadRoles.tsx`, `vice-captain`/`transfer-owner`/`stats` APIs & `club-team.tsx`, capability-gated `teams.tsx`, `team-management.test.ts` + `cricket.test.ts` + `squad-roles.test.ts` (8/8), FE/BE `typecheck` & FE `lint` passing. |
| 8 | Five-step resumable tournament creation wizard | **Done** | Phase 7 | Extended durable `TournamentDraft` in `local-data.ts` and upgraded `tournaments/create.tsx` (Details w/ organizer/description/dates/timeZone, 7 executable formats w/ match estimates, engine-supported rules & tie/rain policy, public-only registration settings w/ capacity/squad size/dates/points, review & publish). Shared `v2.test.ts` 11/11, FE `typecheck` & `lint` passing. |
| 9 | Native tournament discovery & public detail hub | **Done** | Phase 8 | Capability-gated `tournaments/discover.tsx` (`Discover`, `Following`, `My tournaments`, `Registrations` w/ search, status/format/overs filters, persistent Follow/Unfollow, pagination), new in-app `tournaments/public.tsx` (7 tabs: Overview, Teams, Matches, Standings, Stats, Updates, Awards), capability-gated `tournaments/index.tsx`. FE `typecheck` & `lint` passing. |
| 10 | In-app tournament registration workflow | **Done** | Phase 9 | Extended `control.ts`/`service.ts`/`routes.ts` with 7 application states (`pending`, `approved`, `rejected`, `changes-requested`, `waitlisted`, `withdrawn`, `disqualified`), versioned squad snapshots (`snapshotVersion`), `request-changes`, `waitlist`, and `applications/withdraw`. Upgraded `Entry` UI in `tournaments/discover.tsx` w/ captain/WK XI guard, status pills, resubmit, and withdraw. Backend `registration.test.ts` + `live-tournament.test.ts` (11/11), FE/BE `typecheck` & FE `lint` passing. |
| 11 | Registration, approval & squad lock UX | Pending | Phase 10 | Transactional approval & duplicate checks. |
| 12 | Venue management & fixture scheduling V3 | Pending | Phase 10 | Persistent venues & interval conflict UI. |
| 13 | Match-day scoring integration & smart prompts | Pending | Phase 6, 12 | Preserve existing scoring accuracy & speed. |
| 14 | Standings, NRR, group tables & knockout bracket | Pending | Phase 13 | Interactive bracket & NRR precision. |
| 15 | Tournament analytics & player comparison | Pending | Phase 14 | Memoized SVG charts from real scorecards. |
| 16 | Awards confirmation, overrides & completion | Pending | Phase 14 | Persistent awards & trophy celebration. |
| 17 | Announcements, RBAC members & activity logs UI | Pending | Phase 11 | Full UI for `0016` backend tables. |
| 18 | Performance, accessibility & responsive QA | Pending | Phase 4–17 | 320–430px, light/dark, reduced motion, font scaling. |
| 19 | Release readiness & final audit | Pending | Phase 18 | Final tests, exports & merge proposal (no auto-merge/OTA). |
