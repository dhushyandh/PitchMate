-- Account removal requests are private; the service operator must review shared
-- sports records before fulfilling a request through Supabase Auth Admin.
CREATE TABLE public.account_deletion_requests (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 request_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 requested_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_deletion_requests FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.account_deletion_requests TO service_role;

-- A cached token is never sufficient for an account that no longer exists.
CREATE FUNCTION public.pitchmate_account_active(p_user uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users WHERE id=p_user);
$$;
REVOKE ALL ON FUNCTION public.pitchmate_account_active(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pitchmate_account_active(uuid) TO service_role;

CREATE FUNCTION public.pitchmate_ready() RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT to_regclass('public.matches') IS NOT NULL
 AND to_regclass('public.live_fixture_events') IS NOT NULL
 AND to_regclass('public.career_projected_matches') IS NOT NULL
 AND to_regclass('public.account_deletion_requests') IS NOT NULL
 AND to_regprocedure('public.commit_fixture_score(uuid,bigint,text,bigint,uuid,jsonb,text,jsonb,boolean)') IS NOT NULL;
$$;
REVOKE ALL ON FUNCTION public.pitchmate_ready() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.pitchmate_ready() TO service_role;

-- Preserve shared results. Ambiguous shared ownership must be resolved by an
-- operator, rather than silently deleting other players' records.
CREATE FUNCTION public.cleanup_deleted_pitchmate_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE m public.matches%ROWTYPE; team record; successor uuid;
BEGIN
 IF EXISTS(SELECT 1 FROM public.live_tournaments t JOIN public.live_tournament_fixtures f ON f.tournament_id=t.id
  WHERE t.owner_id=OLD.id AND f.scorer_id IS NOT NULL AND f.scorer_id<>OLD.id) THEN
  RAISE EXCEPTION 'Shared tournament ownership requires operator review';
 END IF;
 FOR m IN SELECT * FROM public.matches WHERE owner_id=OLD.id OR active_scorer_id=OLD.id OR representative_a_id=OLD.id
  OR representative_b_id=OLD.id OR previous_scorer_id=OLD.id OR confirmations ? OLD.id::text
  OR player_links @> jsonb_build_array(jsonb_build_object('userId',OLD.id::text))
  OR corrections @> jsonb_build_array(jsonb_build_object('actorId',OLD.id::text)) ORDER BY id FOR UPDATE LOOP
  successor:=coalesce(nullif(m.representative_a_id,OLD.id),nullif(m.representative_b_id,OLD.id));
  IF (m.owner_id=OLD.id OR m.active_scorer_id=OLD.id) AND successor IS NULL THEN
   IF EXISTS(SELECT 1 FROM jsonb_array_elements(m.player_links) l WHERE l->>'userId'<>OLD.id::text)
      OR EXISTS(SELECT 1 FROM public.player_match_performances p WHERE p.match_id=m.id AND p.user_id<>OLD.id) THEN
    RAISE EXCEPTION 'Shared match ownership requires operator review';
   END IF;
   DELETE FROM public.matches WHERE id=m.id;
  ELSE
   UPDATE public.matches SET
    owner_id=CASE WHEN owner_id=OLD.id THEN successor ELSE owner_id END,
    active_scorer_id=CASE WHEN active_scorer_id=OLD.id THEN successor ELSE active_scorer_id END,
    representative_a_id=nullif(representative_a_id,OLD.id), representative_b_id=nullif(representative_b_id,OLD.id),
    previous_scorer_id=nullif(previous_scorer_id,OLD.id),
    verified_at=CASE WHEN scorecard->>'phase'='completed' AND representative_a_id IS NOT NULL AND representative_b_id IS NOT NULL
      AND confirmations ? representative_a_id::text AND confirmations ? representative_b_id::text THEN coalesce(verified_at,updated_at) ELSE verified_at END,
    confirmations=confirmations-OLD.id::text,
    player_links=coalesce((SELECT jsonb_agg(l ORDER BY n) FROM jsonb_array_elements(m.player_links) WITH ORDINALITY x(l,n) WHERE l->>'userId'<>OLD.id::text),'[]'::jsonb),
    corrections=coalesce((SELECT jsonb_agg(CASE WHEN c->>'actorId'=OLD.id::text THEN jsonb_set(c,'{actorId}','null'::jsonb) ELSE c END ORDER BY n)
      FROM jsonb_array_elements(m.corrections) WITH ORDINALITY x(c,n)),'[]'::jsonb),
    representative_invite=CASE WHEN m.representative_a_id=OLD.id OR m.representative_b_id=OLD.id THEN NULL ELSE representative_invite END,
    viewer_invite=CASE WHEN m.representative_a_id=OLD.id OR m.representative_b_id=OLD.id THEN NULL ELSE viewer_invite END,
    version=version+1,scoring_epoch=scoring_epoch+1
   WHERE id=m.id;
  END IF;
 END LOOP;
 FOR team IN SELECT id FROM public.cricket_teams WHERE owner_id=OLD.id ORDER BY id FOR UPDATE LOOP
  SELECT user_id INTO successor FROM public.cricket_members WHERE team_id=team.id AND user_id<>OLD.id ORDER BY joined_at,user_id LIMIT 1;
  IF successor IS NULL THEN DELETE FROM public.cricket_teams WHERE id=team.id;
  ELSE UPDATE public.cricket_teams SET owner_id=successor,code_hash=encode(sha256(gen_random_uuid()::text::bytea),'hex') WHERE id=team.id;
  END IF;
 END LOOP;
 DELETE FROM public.live_tournaments WHERE owner_id=OLD.id;
 UPDATE public.live_tournament_fixtures SET scorer_id=NULL,invite_hash=NULL,invite_expires=NULL,version=version+1 WHERE scorer_id=OLD.id;
 RETURN OLD;
END; $$;
REVOKE ALL ON FUNCTION public.cleanup_deleted_pitchmate_user() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER pitchmate_cleanup_user BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.cleanup_deleted_pitchmate_user();
