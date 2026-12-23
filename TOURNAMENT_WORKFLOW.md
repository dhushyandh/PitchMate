# Tournament controls and team entry

## Test the app

Use Node 26.15.1. Install dependencies with npm ci in both backend and frontend if needed. Start the backend with npm run dev in backend and start Expo with npx expo start --clear in frontend. Use the project's existing environment configuration. The frontend API URL must be the reachable PitchMate API origin. The client adds /api/v1.

1. For an offline event, choose Tournaments → Create tournament → Pick squads. Choose a saved squad or enter comma-separated names. New tournaments require 11–15 distinct members per squad. Friendly matches and older competitions retain their existing rules.
2. For online registration, sign in, choose Open registration, select the format and publish. Team owners open Discover, select the event, choose their registered club and select starters followed by reserves. Set a captain and keeper in the club first. The same person may hold both roles. Applications are private. An individual account may only be approved on one squad in the event.
3. The organizer opens Applications, reviews each lineup and approves or returns it with a reason. Team owners can check the decision and resubmit during registration. Close registration after all applications have a decision. This freezes squads and generates the entire draw atomically. After closing, teams cannot join in progress.
4. In Manage tournament, exchange two draw positions before any match is created or results recorded. The change affects every round. Venue, time and scorer stay with the fixture slot. Edit individual fixtures and assign scorers from Fixtures. Start the tournament when ready. Online registrations support up to 16 teams and a maximum of 64 distinct applications.
5. When starting a fixture the scorer confirms the XI, swapping reserves as needed. Roles prioritize eligible choices. The scorer may still choose an eligible player outside their usual role. A registered player's role comes from the saved cricket profile. For a local team use Edit player. Existing scorecards keep their original snapshots.
6. Public viewers can open the event URL and match links without signing in. Newly listed events appear in Discover. Older link-only events stay unlisted. Hiding public access removes a listing. The public scorecard shows recent deliveries and innings figures.
7. Pause to stop scoring temporarily. Cancellation is permanent and preserves the scorecards. Disqualification retains completed results, excludes the team from qualification and awards remaining opponents walkovers without adding runs or deliveries to NRR. Confirmations require a reason. Pending offline actions must be checked against the refreshed tournament before retry.

## Competition rules

New 11-a-side events rank by points, wins, aggregate net run rate, head-to-head points within the tied group, then original seed. In the registration flow seed order follows application order, subject to draw swaps. Two points for a win, one for an unresolved tie or no result, zero for a loss. League + semi-finals pairs first against fourth and second against third. Knockout ties require a recorded on-field decision.

NRR uses the difference between runs scored per six effective balls faced and runs conceded per six effective balls bowled across the league. All-out innings use their full quota. No results and administrative wins are excluded. A zero-legal-ball chase is flagged as unavailable. There is no DLS calculation or automatic Super Over scoring in this change.

## Release checklist

- Test against a staging project with migrations through 0014. Back up the database, apply 0015_tournament_registration.sql, deploy the API, then the updated client. The new RPC is service-role only. Existing local events remain independent of their published online copies.
- Test Google sign-in with distinct organizer, team owner and scorer accounts. Verify profile roles, duplicate applications, live scoring, public links, disabled access during a pause, and offline restart on a signed Android build.
- Older clients do not understand new event states and bracket formats. Test upgrades and backup restore before public rollout. If rollback is necessary stop new event creation and keep a compatible API for events already created. Preserve all registrations, scores and activity history.
- Fixture conflict checks cover identical scheduled starts for a shared venue or known squad. They do not estimate game durations. Review overlaps and future qualifiers manually.
