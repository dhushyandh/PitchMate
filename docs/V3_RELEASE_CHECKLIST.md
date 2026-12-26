# PitchMate Cricket Workflow V3 — Release Checklist

## Automated Pre-Release Gates
- [x] Shared, frontend and migration tests pass (**150/150**)
- [x] Backend TypeScript check passes (**0 errors**)
- [x] Backend full test suite passes (**76/76 including Redis**)
- [x] Frontend TypeScript check passes (**0 errors**)
- [x] Frontend ESLint passes (**0 errors, 0 warnings**)
- [x] No changes to `frontend/package.json` or `frontend/app.json` (no new native deps)
- [x] No modifications to existing migrations `0001`–`0021`
- [x] Public legal, privacy, terms, and account deletion webpages preserved

## Staging verification
- [ ] Check database policies and migrations through `0024` with authenticated staging users.
- [ ] Verify the existing and updated clients against the staged API. Check scorer assignments, revocation and public views.
- [ ] Validate spectator traffic and concurrent scoring in staging.

## Manual Physical-Device Testing Checklist
- [ ] Run the [creator, viewer and scorer checks](V3_IMPLEMENTATION_STATUS.md#verification-and-rollout) across two accounts and on a shared device.
- [ ] Confirm the signed Android app opens deep links, handles Google sign-in and has the correct API URL.
- [ ] Cold start offline as guest (`LOCAL_GUEST`): verify Home, Matches, Teams, local scoring, and local stats work without login prompts.
- [ ] Sign in with Google online (`AUTHENTICATED_ONLINE`): verify Discover, Following, Live matches, Shared matches, and Registered teams appear cleanly.
- [ ] Toggle Airplane Mode while signed in (`AUTHENTICATED_OFFLINE`): verify user is **not** signed out and local scoring continues.
- [ ] Test light and dark mode at 320px, 360px, 390px, and 430px logical widths.
- [ ] Verify floating bottom navigation never blocks content or keyboard inputs.
- [ ] Test camera QR scan & share-sheet invite flow between two physical devices.
- [ ] Test shared match handover, emergency takeover disclosure, and stale scorer rejection.
- [ ] Test Android hardware back button across nested tournament & match screens.

## Explicit Release Holds (Do Not Run Without Approval)
- [ ] Merge `feat/tournament-workflow-v3` → `main`
- [ ] Apply any outstanding migrations through `0024` on production Supabase after staging sign-off
- [ ] Deploy updated backend to Render
- [ ] Publish EAS OTA update (verify `EXPO_PUBLIC_API_URL` in exported `.hbc` bundle first!)
- [ ] Generate release APK / AAB
