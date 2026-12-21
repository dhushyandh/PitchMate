-- Pitchmate v0.16: Append-only match events, incremental career read models,
-- and targeted composite/partial indexes.
-- Strictly backward-compatible: existing tables and older APK clients remain unaffected.

-- 1. Append-only scoring event log (dual-write / backfill target alongside public.matches.events)
CREATE TABLE IF NOT EXISTS public.match_events (
  match_id text NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  seq integer NOT NULL CHECK (seq >= 1),
  event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 100),
  command jsonb NOT NULL CHECK (jsonb_typeof(command) = 'object'),
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  correction_id text,
  PRIMARY KEY (match_id, seq),
  UNIQUE (match_id, event_id)
);

CREATE INDEX IF NOT EXISTS match_events_active_idx
  ON public.match_events (match_id, seq)
  WHERE revoked_at IS NULL;

-- 2. Incremental player career read model (O(1) profile reads instead of scanning all completed matches)
CREATE TABLE IF NOT EXISTS public.player_career_stats (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  matches integer NOT NULL DEFAULT 0 CHECK (matches >= 0),
  wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  runs integer NOT NULL DEFAULT 0 CHECK (runs >= 0),
  balls integer NOT NULL DEFAULT 0 CHECK (balls >= 0),
  fours integer NOT NULL DEFAULT 0 CHECK (fours >= 0),
  sixes integer NOT NULL DEFAULT 0 CHECK (sixes >= 0),
  high_score integer NOT NULL DEFAULT 0 CHECK (high_score >= 0),
  wickets integer NOT NULL DEFAULT 0 CHECK (wickets >= 0),
  bowled_balls integer NOT NULL DEFAULT 0 CHECK (bowled_balls >= 0),
  conceded integer NOT NULL DEFAULT 0 CHECK (conceded >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Idempotent per-match player performance table (prevents double-counting on retries)
CREATE TABLE IF NOT EXISTS public.player_match_performances (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  match_id text NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  team_name text NOT NULL,
  opponent_name text NOT NULL,
  played_at timestamptz NOT NULL,
  result text NOT NULL,
  won boolean NOT NULL DEFAULT false,
  batted boolean NOT NULL DEFAULT false,
  bowled boolean NOT NULL DEFAULT false,
  runs integer NOT NULL DEFAULT 0,
  balls integer NOT NULL DEFAULT 0,
  fours integer NOT NULL DEFAULT 0,
  sixes integer NOT NULL DEFAULT 0,
  wickets integer NOT NULL DEFAULT 0,
  bowled_balls integer NOT NULL DEFAULT 0,
  conceded integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, match_id)
);

CREATE INDEX IF NOT EXISTS player_match_perf_recent_idx
  ON public.player_match_performances (user_id, played_at DESC, match_id);

-- 4. Targeted partial & composite indexes for actual query patterns
CREATE INDEX IF NOT EXISTS matches_completed_updated_idx
  ON public.matches (updated_at DESC, id)
  WHERE (scorecard->>'phase') = 'completed';

CREATE INDEX IF NOT EXISTS matches_active_scorer_idx
  ON public.matches (active_scorer_id, updated_at DESC)
  WHERE (scorecard->>'phase') <> 'completed';

CREATE INDEX IF NOT EXISTS live_tournaments_published_idx
  ON public.live_tournaments (created_at DESC, id)
  WHERE published = true;

-- 5. Strict service-role-only access (matching 0001-0008 security model)
ALTER TABLE public.match_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_career_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_match_performances ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.match_events, public.player_career_stats, public.player_match_performances
  FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.match_events, public.player_career_stats, public.player_match_performances
  TO service_role;

-- 6. Safe, idempotent backfill helper for existing matches.events rows
CREATE OR REPLACE FUNCTION public.backfill_match_events(p_limit integer DEFAULT 200)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  rec record;
  inserted_count integer := 0;
BEGIN
  FOR rec IN
    SELECT m.id, m.events
    FROM public.matches m
    WHERE jsonb_typeof(m.events) = 'array'
      AND jsonb_array_length(m.events) > 0
      AND NOT EXISTS (SELECT 1 FROM public.match_events me WHERE me.match_id = m.id)
    LIMIT GREATEST(1, LEAST(p_limit, 1000))
  LOOP
    INSERT INTO public.match_events (match_id, seq, event_id, command, recorded_at)
    SELECT
      rec.id,
      e.ordinality::integer,
      e.value->>'id',
      e.value - 'id' - 'at',
      COALESCE(NULLIF(e.value->>'at', '')::timestamptz, pg_catalog.now())
    FROM jsonb_array_elements(rec.events) WITH ORDINALITY AS e(value, ordinality)
    WHERE e.value ? 'id'
    ON CONFLICT (match_id, event_id) DO NOTHING;
    inserted_count := inserted_count + 1;
  END LOOP;
  RETURN inserted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.backfill_match_events(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.backfill_match_events(integer) TO service_role;
