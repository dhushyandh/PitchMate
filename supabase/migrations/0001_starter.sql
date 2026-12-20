-- Phase 1 cloud aggregate. Private owner-only access; team representatives will be
-- added by a subsequent migration. Never expose the service role key to the app.
CREATE TABLE public.matches (
  id text PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES auth.users(id),
  active_scorer_id uuid NOT NULL REFERENCES auth.users(id),
  config jsonb NOT NULL,
  events jsonb NOT NULL DEFAULT '[]'::jsonb,
  scorecard jsonb NOT NULL,
  version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.matches FROM anon, authenticated;
-- All reads and writes in this starter go through the backend's authorization.
CREATE INDEX matches_owner_idx ON public.matches(owner_id);
