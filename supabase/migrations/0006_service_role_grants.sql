-- Incremental migration: explicitly grant service_role privileges on public.matches.
-- Required on Supabase projects where default privileges do not auto-grant public tables to service_role.
-- Matches the explicit grants already present in 0004_cricket_profiles.sql.
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.matches TO service_role;
REVOKE ALL ON TABLE public.matches FROM anon, authenticated;
