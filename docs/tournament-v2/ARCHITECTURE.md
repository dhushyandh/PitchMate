# PitchMate Tournament Management V2 — Architecture

## Overview
Tournament Management V2 extends PitchMate's modular monolith with pure, shared TypeScript domain engines reused across offline SQLite mode, the Node/Express API, and React Native (Expo).

## Shared Domain Modules (`shared/tournament/`)
- `index.ts` — Core tournament types, validation, deterministic fixture generation, standings, NRR, leaders, and access guards (preserved backward-compatible).
- `controls.ts` — Offline competition controls (swap draw slots, disqualify, pause, resume, start, cancel).
- `lifecycle.ts` — 10-state tournament lifecycle state machine (`DRAFT` → `ARCHIVED`), transition validation, RBAC permission matrix (`OWNER`, `ADMIN`, `SCORER`, `UMPIRE`, `TEAM_MANAGER`, `PLAYER`, `VIEWER`), legacy phase mapping, and contextual `getNextActionHint()`.
- `formats.ts` — Format metadata catalog (single round robin, double round robin, league+final, league+semis, league+playoffs, knockout, group+knockout) and match rule presets (`T5`, `T6`, `T10`, `T20`, `ODI`, `Custom`).
- `scheduler.ts` — Interval-based multi-ground automatic fixture scheduler checking ground buffers, venue operating hours, team rest windows, and daily match limits, plus single-edit conflict detection.
- `awards.ts` — Transparent automatic award suggestion engine derived strictly from completed scorecards (`orange-cap`, `purple-cap`, `most-sixes`, `best-strike-rate`, `best-economy`, `player-of-tournament`).

## Backend (`backend/src/modules/tournaments/`)
- `routes.ts` — Existing `/api/v1/live-tournaments` & `/api/v1/public/tournaments` routes (100% preserved).
- `v2-routes.ts` — Stateless V2 planning endpoints mounted at `/api/v1/tournaments`:
  - `GET /api/v1/tournaments/formats`
  - `POST /api/v1/tournaments/fixtures/preview`
  - `POST /api/v1/tournaments/schedule/preview`
  - `POST /api/v1/tournaments/awards/suggest`

## Database (`supabase/migrations/0016_tournament_management_v2.sql`)
Additive tables referencing `public.live_tournaments(id)` with RLS enabled and direct client access revoked (`service_role` only):
- `tournament_venues`
- `tournament_members`
- `tournament_followers`
- `tournament_awards`
- `tournament_announcements`
- `tournament_activity_logs`

## Mobile UI (`frontend/src/`)
- `components/TournamentV2Cards.tsx` — Theme-aware `StatusBadge`, `NextActionCard`, and `AwardCard`.
- `app/tournaments/index.tsx` — Upgraded Tournament Home with header search, lifecycle status badges, contextual action labels, and progress bars.
- `app/tournaments/[id].tsx` — Dashboard with `NextActionCard` guidance and direct `Awards` access.
- `app/tournaments/awards.tsx` — Automatic Tournament Awards & Honours screen with Champions Poster shortcut.
