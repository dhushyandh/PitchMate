# PitchMate Cricket Workflow V3 — Known Limitations & Future Work

1. **Optional live SQL persistence (migration `0022` deferred):**
   - `handover_log` / `pending_transfer` on shared matches and `vice_captain_id` / `short_name` / `manager_ids` on registered teams are additive optional fields. Live Supabase cold-restart persistence requires authoring and applying additive migration `0022` after approval.
2. **Realtime SSE on native iOS/Android:**
   - Fetch streaming SSE is active on web; native iOS/Android uses safe bounded polling (5–6s fallback, 25s authoritative refresh, plus foreground resume refresh).
3. **Manual fixture creation & per-fixture lock UI:**
   - Individual fixture date/time/ground editing and automatic/hybrid scheduling are complete; a standalone ad-hoc fixture creation form with explicit lock toggle is not included in V3.
4. **DLS / Super Over auto-calculation:**
   - Revised targets and knockout tie-break winners are never fabricated; authorized organizer entry is required when needed.
5. **External push notifications:**
   - In-app persistent notifications are implemented with zero native SDK changes. Remote push notifications (FCM/APNs) require a new native build and are intentionally deferred.
6. **Staged load testing & screenshots:**
   - Synthetic load benchmarks (100–5,000 spectators / 50 simultaneous matches) and live multi-device UI screenshots were not executed against staging/production infrastructure during this branch audit.
7. **Redis multi-instance test:**
   - Skipped in local test run (1 skipped) when `TEST_REDIS_URL` is not configured.
8. **Registration reopen after fixtures exist:**
   - `control.ts` removes raw `applications` rows when closing registration; safe reopening after fixture generation requires retaining archived applications in a future additive migration.
