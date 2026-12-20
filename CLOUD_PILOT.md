# Pitchmate — first real-match pilot

The app has a configured-source workflow, but no live credentials are included. Use your own Supabase project and two distinct Google accounts; do not reuse an unrelated production database.

## Setup
1. Create the Supabase project. In its SQL Editor apply migrations 0001–0005 in order, once each (on an existing project, apply only unapplied migrations). The tables are private to the service role; do not give the mobile app the service role key.
2. Follow GOOGLE_AUTH_SETUP.md. Keep Google client secret in the private Supabase setup environment/dashboard. Google login credentials and temporary management token should never be shared or committed.
3. Fill backend/.env from its template. Generate a strong random MATCH_INVITE_PEPPER and keep it stable: changing it invalidates existing invitations and team codes. Set WEB_ORIGINS to the exact development web origin if using web. Start `npm ci` then `npm run dev` inside backend. GET /health should return status ok, cloudConfigured true and version 0.9.0. This checks config presence, not database access; verify the authenticated routes below.
4. Fill frontend/.env from its template. Use the Supabase public/publishable key, and your backend URL reachable from both phones (PC LAN IP during local development). Install a development or preview APK. The custom OAuth scheme is not intended for Expo Go.
5. On both phones sign in with two different Google accounts. Save cricket profiles. Confirm that the second phone can reach the Express API and Supabase before playing.

## Acceptance checklist
- [ ] A creates a shared match; B joins as opposition using PIN and then separately test the QR invitation.
- [ ] A records runs and wickets, both scorecards converge and B cannot score.
- [ ] A cancels undo (no change), then confirms undo (both scorecards recalculate). Correction count increases.
- [ ] Disconnect A during a delivery, reconnect, tap Retry last update and verify no duplicate delivery. If the app was closed before retrying, review the server history before scoring.
- [ ] Finish first innings, undo the last action if necessary, then confirm and hand over. A becomes read-only and B becomes active. First innings can no longer be undone.
- [ ] B starts second innings, tests over changes and previous-bowler rejection, and scores the winning ball. Confirm result on both phones.
- [ ] A and B sign out and sign in again on a clean install; shared match appears without re-entering invitation. Live/Completed filters and stats update correctly.
- [ ] Third phone joins with viewer PIN/QR; viewer can see score updates/corrections but has no write access. Expired/rotated credentials fail.
- [ ] Test Instagram/WhatsApp sharing through the system chooser, camera QR, app background/resume, keyboard and safe-area layout.
- [ ] Verify registered career stats only after both representatives confirm. Local-only matches still work offline.

## Release gates
Real Supabase database/realtime policy checks; real Google login and native deep-link handling; physical-device pilot; privacy review and signed Android release. Never claim these passed based only on test fixtures. Keep the source offline archive and the live project separate.
