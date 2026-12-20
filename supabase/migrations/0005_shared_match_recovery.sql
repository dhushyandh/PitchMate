-- Atomic, service-role-only correction audit, retained even after the event is removed.
ALTER TABLE public.matches
  ADD COLUMN corrections jsonb NOT NULL DEFAULT '[]'::jsonb
  CHECK (jsonb_typeof(corrections) = 'array');
CREATE INDEX matches_rep_a_updated_idx ON public.matches(representative_a_id, updated_at DESC, id);
CREATE INDEX matches_rep_b_updated_idx ON public.matches(representative_b_id, updated_at DESC, id);
