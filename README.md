# Pitchmate · 0.14.0 — live tournaments and sharing

Local cricket scorecard, built with Expo SDK 58, React Native, TypeScript, Express and Supabase. No test teams, players or score data are seeded by the application.

See [v0.14 release notes](V0.14_RELEASE.md) for online tournament sharing, fixture permissions and posters. See [v0.13 release notes](V0.13_RELEASE.md) for tournament formats, fixtures, points tables, leaderboards, roster management, backup and deployment details.

## Run locally (Android)
Use Node.js **26.15.1 LTS** and npm. The runtime is pinned in .nvmrc, .node-version, both package engines and the EAS profiles. Extract the entire source archive, preserving its directory structure. If using nvm, run `nvm install 26.15.1` and `nvm use 26.15.1` before installing dependencies. Expo 58.1.4 is the latest stable release checked on 20 December 2026; SDK 59 remains beta, so do not upgrade to it yet.
```bash
cd frontend
npm ci
npx expo start
```
Local matches work without cloud configuration. Android uses SQLite; the browser development preview uses localStorage. The Android JavaScript export and browser application are verified; a signed APK, physical-device test and iOS test are not included. The EAS preview profile is configured for an APK after app setup/signing.

## Browser preview
```bash
cd frontend
npm ci
npx expo start --web
```
The milestone screenshots are from the actual Expo web UI. Registered-profile previews use a test-only authenticated session and the real Express endpoints with an in-memory repository; match statistics derive from recorded test-match events. No fixture credentials, seeded demo data, or live service secrets are shipped.

## Enable cloud collaboration
1. Create a Supabase project and apply SQL migrations 0001 through 0010 in order. Review and test the private Realtime policy in a staging project.
2. Follow [Google sign-in setup](GOOGLE_AUTH_SETUP.md). Copy `supabase/.env.example` to `supabase/.env`, add your private Google Web OAuth client credentials and configure the hosted Supabase Auth provider using the dry-run/apply script or dashboard. Allow `pitchmate://auth-callback` and the exact web auth callback URL. A development build is needed for the native custom scheme.
3. Copy backend/.env.example to backend/.env, configure SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and a unique MATCH_INVITE_PEPPER (at least 32 characters; generate a secure random value locally). Do **not** put these server secrets in the mobile application or share them in public repos.
4. Run the backend:
```bash
cd backend
npm ci
npm run dev
```
5. Copy frontend/.env.example to frontend/.env. Set EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY (public/anon or publishable key), and EXPO_PUBLIC_API_URL (reachable backend URL, not localhost on a separate phone). Restart Expo. For browser use include its origin in backend WEB_ORIGINS. Production deployments require HTTPS and appropriate rate-limit/proxy configuration.
6. In Profile sign in with Google. Create a shared match, choose your representative side, generate an opposition invitation, and scan the QR or enter the match ID + PIN with the other authenticated account. Viewer invitations are separate.
7. In first innings the authorized scorer writes. Confirm the first innings to transfer scoring authority to the second batting team's representative, or retain the first scorer if no other rep joined. If the second scorer is unavailable, the previous scorer can explicitly claim fallback before the chase begins.
8. On completion, both representatives can confirm the result independently.

**Configuration and real two-device cloud testing are still pending.** The source has the client integrations, migrations and endpoint logic, but no live Supabase project, Google OAuth credentials, deployed backend or EAS credentials are included or configured. API automated collaboration tests run against an isolated test-only CAS repository, not a live database.

## Core workflows
- Saved teams and player search; manual team/player entry for casual matches.
- Local scoring, wickets, extras, strike rotation, innings, scorecard, local undo and shareable PNG scorecards.
- Refined layered pastel glass-inspired UI, two-sided match summaries, squad cards, profile stats, sticky scoring keypad and match creation button.
- Join screen distinguishes representative and viewer; active scorer can open QR/PIN invitations without leaving scoring. Shared match shows the scorer team, joined representatives, connection status and eligible innings-break fallback. A synchronous write lock prevents overlapping client mutations.
- Private representative invitations are single-use and expire after 30 minutes; viewer tokens and PINs expire after 7 days, are read-only, and rotate when a new viewer invitation is created. Credentials are HMAC hashed server-side; redemption is rate limited.
- Version-checked updates prevent concurrent overwrites. Scoring epoch changes with handover; old scorers cannot write. Event identifiers prevent duplicate delivery retries.
- Supabase private broadcast sends only a version notification, then the app fetches a protected scorecard. A four-second representative polling fallback and five-second spectator polling exist.
- QR invitations use the native app scheme for joining. The browser preview uses PIN/token entry; a standalone public link website is not yet deployed.
- Postgres aggregate stores the event history and score snapshot. The database tables remain service-role-only; the API verifies authenticated representative identity and sanitizes viewer responses.

## Scorecard and match analytics
- Match screen: Scoring, Scorecard and Analytics tabs. Select either innings; each expandable over shows individual deliveries, bowler, total runs, wickets and cumulative score.
- Runs-per-over bars, cumulative innings comparison, chase target/runs remaining/balls left/required run rate, top batter and bowler, dot balls, boundaries, partnerships and fall of wickets.
- Delivery history and statistics derive from the same event log as the scorecard, including extras, wickets and local undo. Old matches with recorded events do not need a data migration. Spectator snapshots expose derived history but not private event identifiers or credentials.
- Open a saved team and choose View player statistics for completed local match history, results, batting (runs, high score, strike rate) and bowling (wickets, overs, economy). Historical statistics match the stable saved-team ID and consistent player name; Registered career statistics are separate, as described below.

## Match celebrations and feedback
- A live match transitioning to completion opens the trophy and confetti result screen. The winner is determined from the recorded innings; ties have a neutral result. The dialog returns to the scorecard, allows sharing on local matches, and can be replayed from a saved result.
- System reduced-motion preferences suppress the celebration particles and entrance motion. The automatic celebration is limited to a focused live match; historical results do not automatically open it.
- A reusable, safe-area-aware notification banner displays boundaries, wickets, innings and over completion, extras, selected-player actions, undo, save confirmations and errors. Notifications replace each other instead of queuing and dismiss automatically; ordinary run taps stay quiet.
- Feedback follows successful saved scoring commands, not optimistic taps. Local writes also use a synchronous lock to prevent accidental duplicate submissions.
- No new native dependencies in this milestone. Registered profiles add private tables and API endpoints.

## Registered player identity and career
1. Sign in with Google and save your cricket profile (name, role, batting hand, bowling style, optional location).
2. In Teams, create a registered team or join via its 12-character code or native QR scanner. Registered teams are independent from local saved squads. Each team supports up to 30 registered players. Only its owner can rotate the code, which invalidates the previous invitation.
3. Create a **shared** match and select registered team suggestions. You can look up the registered opposition using their team code without joining their roster. The server replaces client-supplied names and rosters with its authoritative registered snapshot; both registered sides' representatives must belong to their respective teams.
4. Select a registered player from that roster while scoring. Exact roster scoring names (case-insensitive) are linked to immutable account IDs; unrelated manual players remain unlinked. Duplicate names in the same roster receive distinct labels. A registered account cannot participate on both sides of a single match.
5. Once both representatives confirm the completed match, the recorded players' career totals and recent performances become available on their signed-in profile. Refresh or revisit Profile. Unused roster members do not receive matches; local/manual-only scores are not retroactively linked, and editing the profile name won't change historical links.
6. Profile shows matches, wins, runs, wickets, highest score, strike rate, boundaries, bowling overs, economy and up to 10 recent performances. Recorded batting/bowling appearances determine participation; fielding-only appearances are not tracked yet.

Backend routes (all authenticated): GET/PUT /api/v1/cricket/profile, GET/POST /api/v1/cricket/teams, POST /api/v1/cricket/teams/lookup, POST /api/v1/cricket/teams/join, GET /api/v1/cricket/teams/:id, POST /api/v1/cricket/teams/:id/code. The additional SQL migration creates service-role-only tables, a match roster identity snapshot, a GIN index, and atomic team creation/join functions. Team codes are stored as HMAC hashes rather than plaintext. Migrations must be applied **before** upgrading the cloud backend.

## Scoring interface refinements
- Floating tabs use device safe-area spacing and a single clear active item; hide the tab bar on keyboard entry. Scroll areas reserve bottom space.
- Undo shows a custom Yes/No dialog for local and eligible shared matches. Shared corrections are recorded privately and version-checked.
- Selecting the previous over's bowler displays an inline warning plus toast, and never submits that command. The underlying engine also rejects consecutive overs by the same bowler.
- Compact high-contrast toast styling with tone icon, dismiss control and animated remaining lifetime.

## Validation
```bash
node --experimental-strip-types --test shared/scoring-engine/*.test.ts
cd backend
npm ci
npm run typecheck
npm test
cd ../frontend
npm ci
npm run typecheck
npm run lint
npx expo export --platform android
npx expo export --platform web
```
See VALIDATION.md for the milestone checks and limitations.

## Important unfinished work
- End-to-end Supabase/Google OAuth and QR handover on two physical phones; apply and validate migrations with a real database.
- Durable offline shared-event outbox and reconciliation, correction requests after handover/result confirmation, full cricket-law coverage and custom rule configuration. Local scoring works offline; online scoring deliberately pauses when disconnected to avoid two scorers diverging. The simplified engine currently handles common deliveries and zero-run striker wickets only.
- Standalone shareable web scorecard link (in-app viewer currently works with credentials once configured), registered-team leave/removal/transfer controls and fielding-only player participation, and release build.
- Browser preview localStorage is solely for local app preview/persistence; native uses SQLite and SecureStore session storage. Verify privacy/security, accessibility, brand availability and staging deployment before release.


## Share Studio and brand identity (v0.7.0)

- The 0.8.0 approved wicket-and-motion-trail app icon, Android adaptive icon and monochrome asset, web favicon, dark native launch screen with fade, Plus Jakarta Sans headings and wordmark, retained lavender glass UI.
- Open any recorded local, shared or viewer scorecard and use **Share scorecard image**. The victory dialog also opens Share Studio. Live matches can share a clearly labelled snapshot; finished matches support result, scorecard and Player of the Match templates.
- Select the Midnight or Lavender poster palette. The player award requires explicitly selecting a recorded batter/bowler and includes only their derived match figures. Same-name players on opposite teams are kept separate. This is a sharer's personal award graphic, not a recorded or verified official award, and does not change career stats.
- Scorecards paginate all batting and bowling rows (up to nine per story). Use Previous/Next and export each page. Result verification is labelled accurately; local and pending shared results are never presented as verified.
- The score snapshot is frozen when opening the editor; the poster excludes invite codes, auth tokens, e-mail addresses and account IDs. Export is on-device with no upload, no image-generation server, and no need for backend connectivity for a loaded match.
- Each image is designed for a 1080 × 1920 PNG story. Browser: download PNG. Native: system image share sheet and save-to-gallery for manual Instagram Story, WhatsApp Status or other compatible posting. Direct Instagram Story intent integration is not included; installed apps determine available share targets. Photo access is add-only (Android <=32 may require legacy write permission); the app blocks broad Android read-media permissions.
- Added native Expo sharing, file-system, splash-screen, media-library and font modules. **Rebuild the development/preview app** before installing this version; an OTA JS update alone is not enough if the older APK lacks these native modules.
- Dark/light poster palettes are independent of the app theme. A full app-wide dark theme, official award voting/persistence and custom photo upload are not part of this release.
- Actual browser PNG download tested at 1080 × 1920. Native Android JS export passes; actual device sharing/gallery permissions, iOS PNG dimensions and Instagram target behavior require physical-device QA.

## Shared scoring reliability (v0.9.0)

- After sign-in, Home and Matches retrieve the representative's server-owned match list. A fresh phone needs no previous device storage or invitation to recover matches already joined. All/Live/Completed filters include shared and local matches. Shared pages contain compact summaries (no credentials, account IDs, roster or full event log). The signed-in user's ID is derived from the authenticated session, not a client-supplied query. The Home preview shows up to three shared matches; Matches supports 20-per-page loading. Offline fallback uses existing local match references, not fabricated scores.
- The active scorer can undo the most recent action with the same confirmation dialog used in local matches, including a wicket, over boundary, innings-ending delivery before handover, or match-ending delivery before either representative confirms the result. Confirming the first innings freezes that innings. The chase opener may be undone without unlocking the first innings. A confirmed result is locked. Pending correction requests after freeze/confirmation are not implemented.
- A correction references the exact last event ID, scoring epoch and match version. The server removes the event from the active scoring log, derives the scorecard and appends an atomic audit entry containing the removed event, actor, timestamp and new version. Only the server holds audit details. Representatives see a count; spectators only receive the corrected score. Duplicate correction IDs and removed scoring event IDs cannot accidentally apply twice.
- If a scoring/undo response is lost, the app pauses scoring and offers Retry last update with the exact original request ID and version. It never re-bases or auto-replays an uncertain delivery. On a version conflict or explicit rejection, refresh and review before continuing. The pending request is currently retained while the scorecard screen stays open, not across app termination: after reopening, always review the last recorded ball before scoring. Shared scoring is not yet an offline scoring mode.
- Apply migration 0005 to the same Pitchmate database before deploying the updated API. See [cloud pilot guide](CLOUD_PILOT.md) for setup and two-phone acceptance criteria.
