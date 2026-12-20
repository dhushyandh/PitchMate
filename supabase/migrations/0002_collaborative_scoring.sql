-- Apply after 0001. Existing starter owners are migrated as Team A representatives.
ALTER TABLE public.matches
  ADD COLUMN representative_a_id uuid REFERENCES auth.users(id),
  ADD COLUMN representative_b_id uuid REFERENCES auth.users(id),
  ADD COLUMN scoring_epoch integer NOT NULL DEFAULT 0 CHECK (scoring_epoch >= 0),
  ADD COLUMN first_innings_confirmed boolean NOT NULL DEFAULT false,
  ADD COLUMN previous_scorer_id uuid REFERENCES auth.users(id),
  ADD COLUMN representative_invite jsonb,
  ADD COLUMN viewer_invite jsonb,
  ADD COLUMN confirmations jsonb NOT NULL DEFAULT '[]'::jsonb;
UPDATE public.matches SET representative_a_id=owner_id;
ALTER TABLE public.matches ADD CONSTRAINT distinct_reps CHECK (representative_a_id IS NULL OR representative_b_id IS NULL OR representative_a_id<>representative_b_id);
-- Keep service-role-only private aggregate access from migration 0001.
-- The Express API sanitizes read-only viewer responses and uses versioned conditional updates.
