# PitchMate Cricket Workflow V3 — Permanent Working Rules

Branch: `feat/tournament-workflow-v3` (branched from `main` at `4db2607`).

## Permanent Product Rules
- Preserve the existing PitchMate purple visual identity, light/dark themes, and floating bottom navigation design.
- Preserve offline cricket scoring, existing user data, scorecards, teams, profiles, and statistics.
- Preserve Google authentication and Sentry integration.
- Never introduce mock production data.
- Published tournaments are always public to signed-in users.
- Offline guests cannot access online matches or tournaments.
- All cricket workflows happen inside the mobile app (remove browser-based cricket viewing and URL sharing from app UI in the designated phase).
- Retain legal, support, and account deletion public webpages (`/privacy`, `/terms`, `/account-deletion`).
- Enforce permissions server-side for every protected operation; never rely exclusively on frontend visibility.
- Never expose Supabase service-role credentials to client code.
- Never silently discard unsynchronized scoring events.
- Maintain shared TypeScript domain logic in `shared/` wherever possible.
- Use additive, backward-compatible migrations; never modify already-applied migration files (`0001`–`0021`).

## Git & Deployment Safety Rules
- Work exclusively on `feat/tournament-workflow-v3`.
- Do not merge into `main`.
- Do not publish OTA updates.
- Do not create an EAS build.
- Do not deploy production services.
- Do not apply migrations to production.
- Do not run load tests against live systems.

## Per-Phase Checklist
1. Run relevant automated regression tests.
2. Run backend and frontend TypeScript checks.
3. Run frontend lint.
4. Test affected API authorization and database operations.
5. Verify offline behavior where applicable.
6. Update `docs/V3_IMPLEMENTATION_STATUS.md`.
7. Commit and push the verified milestone to `feat/tournament-workflow-v3`.
8. Disclose failures, limitations, and untested behavior honestly.
