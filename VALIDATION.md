# Validation report — 0.9.0

- Shared scoring, analytics, posters, authentication callback and setup-script tests: 27/27 passed. Backend: 17/17 passed (three additional collaboration tests). Total: 44/44.
- Frontend and backend TypeScript, frontend lint, normal web and Android JavaScript exports: passed.
- Actual mobile-width Expo web application, configured test-only build, and Express API with a test-only isolated CAS repository: three independent browser accounts. Both representatives recovered the shared match without previous match storage; unaffiliated account saw none. Live/Completed filtering worked. Simulated a lost response after the server committed a boundary: retrying the exact request did not add a second delivery. Cancelled undo preserved the score; confirmed undo recalculated and propagated to opposition via polling. First innings confirmation transferred scoring access, and the other account could start the chase. No page errors.
- Privacy assertions include scoped listing, no internal account/event/invite fields in summaries, no audit details to spectators, denied outsider/representative corrections, stale version and wrong-target rejection, idempotent correction retry, prevention of replaying an undone event, and no undo into a locked first innings or confirmed result.
- New backend requires SQL migration 0005. No native dependencies were added. No live Supabase project, Google consent flow, actual Realtime channel, physical devices, QR camera, signed APK or EAS release build were tested. Pending uncertain updates are in memory while the match screen is open; a durable offline outbox is not implemented.

# Previous milestone validation — 0.8.0

- Approved wicket-and-motion Concept A is used for the app icon, adaptive/monochrome assets, splash, favicon, home branding and result posters. Existing pastel screens retain their layout; bottom navigation is now dark with a lavender active state.
- Shared scoring, poster, OAuth callback and configuration-script tests: 27/27 passed. API tests: 14/14 passed.
- Frontend and backend TypeScript checks, frontend ESLint, web and Android JavaScript exports: passed.
- Real mobile-width Expo web QA: navigation, local scoring, victory and Share Studio, actual 1080 × 1920 PNG export.
- Auth-enabled test-only browser build exercised the PKCE authorize request, denied-login recovery, simulated authorization-code exchange, authenticated profile and sign-out. No page errors. The test provider was simulated; live Google/Supabase requests, native callback delivery, signed APK and physical-device testing remain pending. The separate test export and intercepted fixture are not part of the archive.
- Hosted provider setup script is dry-run by default and tested against mocked Management API responses; no cloud configuration was changed. Google credentials and management tokens are private and must not be placed in the Expo environment.
- Updated launcher icon and splash require a new native build.

# Previous milestone validation — 0.7.0

Runtime: Node.js 26.15.1 LTS, Expo SDK 58.1.4.

- Shared event/scoring and poster logic: 20/20 tests passed (16 prior + 4 new). New tests assert winner/tie and verified labels, same-name player separation, cross-innings batting/bowling aggregation, and no lost rows when paginating a 30-batter/30-bowler innings.
- API tests: 14/14 passed (unchanged backend).
- Frontend TypeScript and ESLint: passed.
- Expo config introspection plus production web/Android JS exports: passed.
- Actual running Expo app browser QA at mobile width: create and score both innings, complete a win, open Share Studio from victory, export actual 1080 × 1920 PNG via browser download, navigate and export both scorecard pages, require award recipient selection, export actual player award stats, switch palette and export, go back and reopen Share Studio; no page errors. Preview screenshots and example PNGs came from this scored test match, not hardcoded production demo data.
- New native Expo modules and config plugins require a fresh native build. Android and iOS physical-device sharing and gallery, direct Instagram Story destination availability and iOS raster dimensions have not been verified. Gallery saves require permission where required by OS. Native sharing uses the OS chooser; direct Instagram-specific intent is not implemented. Shared/live match poster entry points are wired but not end-to-end tested against a live Supabase deployment. Award selection is not persisted as an official award. Full app-wide dark theme is deferred.

# Previous milestone validation — 0.6.0

Runtime: Node.js 26.15.1 LTS, Expo SDK 58.1.4.

- Shared scoring engine: 16/16 tests passed.
- API tests: 14/14 passed, including registered profile authorization, team invites and rotation, idempotent membership, server-owned roster snapshots, representative membership checks, verified match statistics, name-edit stability, unused-player exclusion, viewer privacy and preventing one account from playing both sides.
- Frontend and backend TypeScript checks: passed.
- Frontend ESLint: passed.
- Expo production JavaScript exports for web and Android: passed. Separate test-only configured web export used for registered profile QA and excluded from the source archive.
- Actual mobile-width browser QA: navigation tabs, boundary toast, cancel/confirm undo and scoring rollback, case-insensitive consecutive-bowler rejection (inline + toast), acceptance of a legitimate new bowler. Registered workflow exercised the actual UI with a test-only authenticated session and real Express API against isolated in-memory repositories: career and latest-match stats derived from a verified match, profile rename retained career totals, joining by team code worked, and team-owner QR generation worked. No page errors.
- No new native dependencies.

Remaining: Live Supabase migration execution, Google OAuth, native camera QR scanning, two-device real-time testing, installed Android APK and native safe-area/keyboard testing are not yet verified. Registered profiles require cloud configuration; only completed shared matches verified by both representatives and linked to registered roster players count. Local matches remain intact but are not credited automatically to an account. Audited shared undo, team departure/removal, and fielding-only player participation remain future work.

