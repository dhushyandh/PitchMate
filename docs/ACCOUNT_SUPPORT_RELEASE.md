# PitchMate 0.21.3 release checklist

## Database and deletion

The service checks in 0013 predate Tournament V2. Stage migration 0018 after 0016 and 0017. Check actual objects if the Supabase migration ledger is empty. Never replay existing DDL based only on an empty ledger. Use a disposable staging project and a backup before approving the production migration.

- Run the backend migration tests and call `select public.pitchmate_ready()` as service_role. The check includes RLS, grants, fixture function signatures and capacity markers, foreign keys and a cleanup trigger. A marker check is a smoke test. Verify both maximum draws on staging.
- Foreign keys are installed NOT VALID to avoid a full scan during rollout. They enforce new references and account deletions. Audit historical unmatched IDs before validating the constraints. Do not blindly remove existing records. Review the six constraints in 0019 in staging and resolve orphan records before running each ALTER.
- Test an ordinary participant, an owner needing transfer, and a user who has backup data. Check that deleting the participant removes membership and follows, clears inviter, author, confirmer, activity actor and target IDs, and preserves unrelated scores. Check free text, historical awards, shared rosters and public links separately. Purge or invalidate cached public views and verify a previously issued token no longer grants access.
- Reverting the app does not recreate removed identifiers. Preserve the database constraints on application rollback. Pause operator processing if the cleanup verification fails.

### Migration history and maintenance

Run `node supabase/check-history.mjs` from the repository root with psql installed and PGHOST, PGDATABASE, PGUSER and a protected password file configured for the intended database. It reads version numbers only. A difference or inaccessible ledger exits nonzero. Matching versions alone do not verify the schema.

On an existing installation with an empty ledger, stop automatic pushes. Restore a backup into isolation, replay the repository through the candidate baseline on a separate fresh Supabase environment and compare schema, functions, policies, triggers, grants and data backfills. Record discrepancies before proceeding. Only mark individually verified versions applied using migration repair on the correct linked project after approval. Never mark 0019 or 0020 based on 0018 readiness. Rerun the history check and inspect a dry run before rollout.

Use 0019 to validate the six references after reviewing orphan counts. If validation fails, investigate the affected relationships before retrying. Do not delete users or scores to pass validation.

0020 uses ordinary index builds that can block writes. For busy installations, prebuild its indexes one at a time with CREATE INDEX CONCURRENTLY outside transactions before applying 0020. Verify definitions and pg_index.indisvalid first, since IF NOT EXISTS skips even an invalid same-name index. Keep the existing partial scorer indexes. The two squad references already narrow the team lookup to one row via its primary key.

## Service and public links

After deploying the backend, check /privacy, /terms, /account-deletion and /delete-account on the public API origin in a signed-out mobile browser. The default deletion page offers a direct email request from outside the app. An existing HTTPS ACCOUNT_PORTAL_URL redirects to a separate hosted deletion portal. Do not point it back to the same API. If using Expo web, allow its callback in Supabase and its origin in WEB_ORIGINS. Confirm the support inbox is monitored. Review the actual retention practices, policy dates, contact and Play Data safety form before publication.

The authenticated app creates an idempotent request for the current user. It displays the request ID and does not erase the phone. Sign-in does not trigger deletion. Check the queue regularly using the operator-only command from backend with protected service credentials.

```sh
node --env-file=.env src/modules/account/admin.ts --list
```

Verify emailed requests through the linked account or another secure ownership check. An email draft is not an authenticated queue entry. For a verified email request without app access, an authorized operator can create the matching request in account_deletion_requests using the verified Auth UUID, preserving an existing request. Never request passwords or OTPs. Review shared records, resolve ownership transfers, revoke sessions, handle owned storage objects and verify that removal is authorized before following the existing admin confirmation procedure. Confirm cleanup and respond to the requester. Keep private identifiers out of issue trackers.

## Sentry and mobile releases

The native SDK requires a fresh build. Do not publish it to 0.21.1 or 0.21.2. Google authentication configuration is inherited unchanged from 97f8f8b.

1. Create a React Native Sentry project and enable server-side data scrubbing. In the matching EAS environment configure EXPO_PUBLIC_SENTRY_DSN, SENTRY_ORG and SENTRY_PROJECT. Store SENTRY_AUTH_TOKEN only as a build secret for source map uploads. Keep it out of public config and source control.
2. Build a preview with the standard preview profile. Recovery builds and development mode skip Sentry initialization. Without the DSN the About screen should show Off. JavaScript events strip free text and identifying fields. Native reports have separate handling and require a privacy check in Sentry.
3. On a disposable test installation, verify a controlled JS error and a native crash, stack symbolication, correct runtime and update attribution, and absence of personal information. Check source maps separately for every OTA. Do not ship a test crash control.
4. Test Settings → Help & support, About us and Delete account in both themes. Cancel before submitting. Use only staging identities for submission, refresh and operator fulfillment tests.

### Shared tournament deletion guard (0021)

Before operator fulfillment, review tournaments owned by the requester with other members or assigned scorers. Migration 0021 blocks the deletion transaction for another member even when nobody else is scoring. The request stays pending. Agree on a successor, review the destination account's tournament limits, source IDs, roles, invitations and access, and complete an authorized transfer before retrying. Do not remove other members to bypass review. The guard does not inspect free text or embedded registrations. Review these separately.

### Android source maps and updates

Preview and production use separate EAS environments and channels, sharing the PitchMate Sentry project. Configure SENTRY_AUTH_TOKEN as a secret in each EAS build environment. For OTA publishing, supply the token separately in the secure environment of the publishing process. Never put it in EXPO_PUBLIC variables. A remote build secret is not a local credential.

From frontend, run `npm run ota:android -- preview --check PATH_TO_EXPORT` for offline map checks only. For an authorized release, use `npm run ota:android -- preview --publish "Release message"` or replace preview with production. This wrapper exports once with the selected profile's public settings, checks debug IDs, uploads the maps to Sentry and only then calls EAS Update with the same artifacts. Plain eas update bypasses these checks. Confirm runtime compatibility before publishing. Verify a new event in Sentry afterward.
