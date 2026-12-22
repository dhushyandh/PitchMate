# PitchMate league release review

Base 807edc2 (v0.21.0). Local testing passed. Hold the public rollout pending staging and device verification.

## Organizer rules

Choose League + playoffs with 4–16 squads. Every pair plays once. The table awards 2 for a win, 1 for a tie or no result and 0 for a loss. It sorts by points, net run rate, wins and original squad order. Missing NRR ranks below a numeric rate on equal points. If all games are abandoned, original order decides qualification. Agree on the seed order before creating the event.

All league results must be decided before Qualifier 1 (first vs second) or the Eliminator (third vs fourth) can start. The loser of Qualifier 1 plays the Eliminator winner in Qualifier 2. Both qualifier winners contest the final. The organizer records a tie-break winner manually. Creating a dependent scorecard locks the relevant earlier results. Playoffs do not alter the league table.

Schedule edits reject identical date and start time for a named venue or known squad in the same tournament. Review provisional matchups after qualification. The check cannot infer game length, travel time, future winners or bookings in other tournaments.

## Local evidence

- Node 26.15.1. Shared and Supabase tests 49, backend 59 including local Redis and PGlite, frontend 19. No skipped tests.
- Both production dependency audits returned zero findings after scoped frontend overrides. Review the overrides when upgrading Expo, and exercise native builds before release.
- TypeScript, Expo lint and Android and web bundle exports passed. A 360 px Chromium session opened the playoff filter and standings with five synthetic teams.
- The loopback benchmark used one API and an in-memory cache. All 100 SSE clients received 20 updates each. The shared-IP test returned 240 successes and 20 rate limits. Test expected crowd sizes behind venue Wi-Fi before changing limits.

## Rollout gates

1. Back up staging and rehearse restore. Apply pending migrations in sequence through 0014_league_playoffs.sql before deploying the API. Verify that service_role can publish 124 fixtures and client roles cannot invoke the RPC. Run the existing staging checks in V0.21_RELEASE.md.
2. Deploy the API before distributing the client. Verify old clients with new-format cloud backups and live events. Older engines do not understand the playoff bracket. Keep an updated reader available if rolling back and preserve existing events.
3. On two physical phones with a signed build, test Google sign-in, scorer handoff, offline restart mid-innings, retries, tie-breaks, locked results and recovery after reconnect. Verify public visibility changes and private scorecard access.
4. Run multi-instance tests through staging HTTPS with real Postgres and Redis. Verify delivery and recovery after cache failure. Test account deletion, retention and restore using disposable data. Confirm hosted CI on the exact release revision.
