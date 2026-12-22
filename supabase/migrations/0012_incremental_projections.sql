-- Additive, service-role-only projections. Keep legacy JSON for old clients and rollback.
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS verified_at timestamptz;
CREATE TABLE public.career_projected_matches (
 match_id text PRIMARY KEY REFERENCES public.matches(id) ON DELETE CASCADE,
 projected_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.career_projected_matches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.career_projected_matches FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.career_projected_matches TO service_role;

-- Compute only the affected match from the authoritative persisted scorecard.
-- Lock affected accounts in a stable order before refreshing aggregate totals.
CREATE FUNCTION public.refresh_match_career(p_id text) RETURNS void
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE m public.matches%ROWTYPE; u uuid; users uuid[]; link jsonb; own_innings jsonb; opp_innings jsonb; batter jsonb; bowler jsonb; side int;
BEGIN
 SELECT * INTO m FROM public.matches WHERE id=p_id FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 SELECT array_agg(DISTINCT user_id ORDER BY user_id) INTO users
 FROM (
  SELECT user_id FROM public.player_match_performances WHERE match_id=p_id
  UNION SELECT (l->>'userId')::uuid FROM jsonb_array_elements(m.player_links) l
 ) a;
 IF users IS NOT NULL THEN
  FOREACH u IN ARRAY users LOOP
   PERFORM pg_advisory_xact_lock(hashtextextended('pitchmate-career:'||u::text,0));
  END LOOP;
 END IF;
 DELETE FROM public.player_match_performances WHERE match_id=p_id;
 IF m.scorecard->>'phase'='completed' AND (m.verified_at IS NOT NULL OR
  (m.representative_a_id IS NOT NULL AND m.representative_b_id IS NOT NULL
   AND m.confirmations ? m.representative_a_id::text AND m.confirmations ? m.representative_b_id::text)) THEN
  FOR link IN SELECT value FROM jsonb_array_elements(m.player_links) LOOP
   u:=(link->>'userId')::uuid; side:=(link->>'side')::int;
   IF NOT EXISTS(SELECT 1 FROM public.cricket_profiles WHERE user_id=u) THEN CONTINUE; END IF;
   own_innings:=NULL; opp_innings:=NULL; batter:=NULL; bowler:=NULL;
   IF (m.scorecard->'innings'->0->>'batting')::int=side THEN
    own_innings:=m.scorecard->'innings'->0; opp_innings:=m.scorecard->'innings'->1;
   ELSE
    own_innings:=m.scorecard->'innings'->1; opp_innings:=m.scorecard->'innings'->0;
   END IF;
   SELECT value INTO batter FROM jsonb_array_elements(own_innings->'batters') WHERE lower(btrim(value->>'name'))=lower(btrim(link->>'scoreName')) LIMIT 1;
   SELECT value INTO bowler FROM jsonb_array_elements(opp_innings->'bowlers') WHERE lower(btrim(value->>'name'))=lower(btrim(link->>'scoreName')) LIMIT 1;
   IF batter IS NULL AND bowler IS NULL THEN CONTINUE; END IF;
   INSERT INTO public.player_match_performances(user_id,match_id,team_name,opponent_name,played_at,result,won,batted,bowled,runs,balls,fours,sixes,wickets,bowled_balls,conceded)
   VALUES(u,m.id,m.config->'teams'->side->>'name',m.config->'teams'->(1-side)->>'name',
    coalesce((m.events->-1->>'at')::timestamptz,m.updated_at),coalesce(m.scorecard->>'result',''),
    coalesce((own_innings->>'runs')::int>(opp_innings->>'runs')::int,false),batter IS NOT NULL,bowler IS NOT NULL,
    coalesce((batter->>'runs')::int,0),coalesce((batter->>'balls')::int,0),coalesce((batter->>'fours')::int,0),coalesce((batter->>'sixes')::int,0),
    coalesce((bowler->>'wickets')::int,0),coalesce((bowler->>'balls')::int,0),coalesce((bowler->>'runs')::int,0))
   ON CONFLICT(user_id,match_id) DO NOTHING;
  END LOOP;
 END IF;
 IF users IS NOT NULL THEN
  FOREACH u IN ARRAY users LOOP
   INSERT INTO public.player_career_stats(user_id,matches,wins,runs,balls,fours,sixes,high_score,wickets,bowled_balls,conceded)
   SELECT u,count(*)::int,(count(*) FILTER(WHERE won))::int,coalesce(sum(runs),0)::int,coalesce(sum(balls),0)::int,
       coalesce(sum(fours),0)::int,coalesce(sum(sixes),0)::int,coalesce(max(runs),0),coalesce(sum(wickets),0)::int,
       coalesce(sum(bowled_balls),0)::int,coalesce(sum(conceded),0)::int
   FROM public.player_match_performances WHERE user_id=u AND EXISTS(SELECT 1 FROM public.cricket_profiles WHERE user_id=u)
   HAVING EXISTS(SELECT 1 FROM public.cricket_profiles WHERE user_id=u)
   ON CONFLICT(user_id) DO UPDATE SET matches=excluded.matches,wins=excluded.wins,runs=excluded.runs,balls=excluded.balls,
    fours=excluded.fours,sixes=excluded.sixes,high_score=excluded.high_score,wickets=excluded.wickets,
    bowled_balls=excluded.bowled_balls,conceded=excluded.conceded,updated_at=now();
  END LOOP;
 END IF;
 INSERT INTO public.career_projected_matches(match_id) VALUES(p_id) ON CONFLICT(match_id) DO UPDATE SET projected_at=now();
END;
$$;
-- The historical verification flag is immutable once both reps confirm a completed score.
CREATE FUNCTION public.mark_match_verified() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.scorecard IS NOT DISTINCT FROM OLD.scorecard AND (OLD.verified_at IS NOT NULL OR
  (OLD.scorecard->>'phase'='completed' AND OLD.representative_a_id IS NOT NULL AND OLD.representative_b_id IS NOT NULL
   AND OLD.confirmations ? OLD.representative_a_id::text AND OLD.confirmations ? OLD.representative_b_id::text)) THEN NEW.verified_at:=coalesce(OLD.verified_at,OLD.updated_at);
 ELSIF NEW.scorecard->>'phase'='completed' AND NEW.representative_a_id IS NOT NULL AND NEW.representative_b_id IS NOT NULL
   AND NEW.confirmations ? NEW.representative_a_id::text AND NEW.confirmations ? NEW.representative_b_id::text THEN
  NEW.verified_at:=coalesce(NEW.verified_at,NEW.updated_at);
 ELSE NEW.verified_at:=NULL; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER pitchmate_mark_verified BEFORE INSERT OR UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.mark_match_verified();
CREATE FUNCTION public.update_match_career() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF (TG_OP='INSERT' AND NEW.verified_at IS NOT NULL) OR (TG_OP='UPDATE' AND (NEW.verified_at IS NOT NULL OR OLD.verified_at IS NOT NULL) AND (NEW.verified_at IS DISTINCT FROM OLD.verified_at OR NEW.player_links IS DISTINCT FROM OLD.player_links OR NEW.scorecard IS DISTINCT FROM OLD.scorecard OR NEW.config IS DISTINCT FROM OLD.config)) THEN
  PERFORM public.refresh_match_career(NEW.id);
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER pitchmate_project_career AFTER INSERT OR UPDATE ON public.matches FOR EACH ROW EXECUTE FUNCTION public.update_match_career();
CREATE FUNCTION public.backfill_career_projections(p_limit int DEFAULT 200) RETURNS int
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE m record; n int:=0;
BEGIN
 FOR m IN SELECT id FROM public.matches WHERE scorecard->>'phase'='completed'
 AND NOT EXISTS(SELECT 1 FROM public.career_projected_matches p WHERE p.match_id=matches.id)
 ORDER BY id LIMIT greatest(1,least(p_limit,500)) FOR UPDATE SKIP LOCKED LOOP
  UPDATE public.matches SET verified_at=verified_at WHERE id=m.id;
  IF NOT EXISTS(SELECT 1 FROM public.career_projected_matches WHERE match_id=m.id) THEN PERFORM public.refresh_match_career(m.id); END IF;
  n:=n+1;
 END LOOP;
 RETURN n;
END; $$;
-- Fall back to legacy profile computation per user until that user's historical records are projected.
CREATE FUNCTION public.read_player_career(p_user uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT CASE WHEN EXISTS(SELECT 1 FROM public.matches m
  WHERE m.player_links @> jsonb_build_array(jsonb_build_object('userId',p_user::text))
  AND m.scorecard->>'phase'='completed' AND NOT EXISTS(SELECT 1 FROM public.career_projected_matches c WHERE c.match_id=m.id))
 THEN NULL ELSE jsonb_build_object(
  'matches',coalesce(s.matches,0),'wins',coalesce(s.wins,0),'runs',coalesce(s.runs,0),'balls',coalesce(s.balls,0),
  'fours',coalesce(s.fours,0),'sixes',coalesce(s.sixes,0),'highScore',coalesce(s.high_score,0),'wickets',coalesce(s.wickets,0),
  'bowledBalls',coalesce(s.bowled_balls,0),'conceded',coalesce(s.conceded,0),
  'recent',coalesce((SELECT jsonb_agg(jsonb_build_object('matchId',p.match_id,'team',p.team_name,'opponent',p.opponent_name,
   'date',p.played_at,'result',p.result,'runs',p.runs,'balls',p.balls,'fours',p.fours,'sixes',p.sixes,'wickets',p.wickets,
   'bowledBalls',p.bowled_balls,'conceded',p.conceded,'batted',p.batted,'bowled',p.bowled) ORDER BY p.played_at DESC,p.match_id)
   FROM (SELECT * FROM public.player_match_performances WHERE user_id=p_user ORDER BY played_at DESC,match_id LIMIT 10)p),'[]'::jsonb))
 END FROM (SELECT 1) a LEFT JOIN public.player_career_stats s ON s.user_id=p_user;
$$;
REVOKE ALL ON FUNCTION public.refresh_match_career(text),public.mark_match_verified(),public.update_match_career(),public.backfill_career_projections(int),public.read_player_career(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_match_career(text),public.mark_match_verified(),public.update_match_career(),public.backfill_career_projections(int),public.read_player_career(uuid) TO service_role;

-- A fixture's legacy JSON is updated inside PostgreSQL from one event/correction delta.
ALTER TABLE public.live_tournament_fixtures ADD COLUMN IF NOT EXISTS scoring_version bigint;
CREATE TABLE public.live_fixture_events (
 tournament_id uuid NOT NULL,
 fixture_key text NOT NULL,
 seq bigint NOT NULL CHECK(seq>0),
 event_id text NOT NULL,
 event jsonb NOT NULL,
 actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 revoked_at timestamptz,
 revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 PRIMARY KEY(tournament_id,fixture_key,seq),
 UNIQUE(tournament_id,fixture_key,event_id),
 FOREIGN KEY(tournament_id,fixture_key) REFERENCES public.live_tournament_fixtures(tournament_id,fixture_key) ON DELETE CASCADE
);
ALTER TABLE public.live_fixture_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.live_fixture_events FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.live_fixture_events TO service_role;
CREATE FUNCTION public.commit_fixture_score(p_id uuid,p_revision bigint,p_key text,p_version bigint,p_actor uuid,p_event jsonb,p_undo text,p_summary jsonb,p_bump boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE t public.live_tournaments%ROWTYPE; f public.live_tournament_fixtures%ROWTYPE; n bigint;
BEGIN
 SELECT * INTO t FROM public.live_tournaments WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR t.revision<>p_revision OR (p_event IS NULL)=(p_undo IS NULL) OR coalesce((t.tournament->>'archived')::boolean,false)
 OR coalesce((t.tournament->'edits'->p_key->>'noResult')::boolean,false) THEN RETURN false; END IF;
 SELECT * INTO f FROM public.live_tournament_fixtures WHERE tournament_id=p_id AND fixture_key=p_key FOR UPDATE;
 IF NOT FOUND OR f.version<>p_version OR coalesce(f.scorer_id,t.owner_id)<>p_actor OR f.match IS NULL THEN RETURN false; END IF;
 IF p_event IS NOT NULL AND f.summary->>'phase'='completed' THEN RETURN false; END IF;
 IF p_undo IS NOT NULL AND (f.match->'events'->-1->>'id' IS DISTINCT FROM p_undo OR t.tournament->'edits'->p_key->>'tieWinnerId' IS NOT NULL) THEN RETURN false; END IF;
 SELECT coalesce(max(seq),0) INTO n FROM public.live_fixture_events WHERE tournament_id=p_id AND fixture_key=p_key;
 IF f.scoring_version IS DISTINCT FROM f.version THEN
  UPDATE public.live_fixture_events SET revoked_at=now()
   WHERE tournament_id=p_id AND fixture_key=p_key AND revoked_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(f.match->'events') e WHERE e->>'id'=event_id);
  INSERT INTO public.live_fixture_events(tournament_id,fixture_key,seq,event_id,event)
   SELECT p_id,p_key,n+row_number() OVER(ORDER BY ord),e->>'id',e
   FROM jsonb_array_elements(f.match->'events') WITH ORDINALITY x(e,ord)
   WHERE NOT EXISTS(SELECT 1 FROM public.live_fixture_events a WHERE a.tournament_id=p_id AND a.fixture_key=p_key AND a.event_id=e->>'id');
  IF (SELECT coalesce(jsonb_agg(event_id ORDER BY seq),'[]'::jsonb) FROM public.live_fixture_events WHERE tournament_id=p_id AND fixture_key=p_key AND revoked_at IS NULL)
    IS DISTINCT FROM jsonb_path_query_array(f.match->'events','$[*].id') THEN RAISE EXCEPTION 'Fixture history reconciliation failed'; END IF;
  SELECT coalesce(max(seq),0) INTO n FROM public.live_fixture_events WHERE tournament_id=p_id AND fixture_key=p_key;
 END IF;
 IF p_event IS NOT NULL THEN
  INSERT INTO public.live_fixture_events(tournament_id,fixture_key,seq,event_id,event,actor_id) VALUES(p_id,p_key,n+1,p_event->>'id',p_event,p_actor);
  f.match:=jsonb_set(f.match,'{events}',(f.match->'events')||jsonb_build_array(p_event));
 ELSE
  UPDATE public.live_fixture_events SET revoked_at=now(),revoked_by=p_actor WHERE tournament_id=p_id AND fixture_key=p_key AND event_id=p_undo AND revoked_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Missing fixture event'; END IF;
  f.match:=jsonb_set(f.match,'{events}',(f.match->'events')-(-1));
 END IF;
 UPDATE public.live_tournament_fixtures SET match=f.match,summary=p_summary,version=version+1,scoring_version=version+1
  WHERE tournament_id=p_id AND fixture_key=p_key;
 IF p_bump THEN UPDATE public.live_tournaments SET revision=revision+1 WHERE id=p_id; END IF;
 RETURN true;
END; $$;
REVOKE ALL ON FUNCTION public.commit_fixture_score(uuid,bigint,text,bigint,uuid,jsonb,text,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_fixture_score(uuid,bigint,text,bigint,uuid,jsonb,text,jsonb,boolean) TO service_role;
