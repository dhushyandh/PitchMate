-- Deploy before the API. A NULL or stale marker forces replay and reconciliation
-- after a legacy writer, metadata update or rollback. No bulk history rewrite.
ALTER TABLE public.matches ADD COLUMN IF NOT EXISTS scoring_version integer;

CREATE OR REPLACE FUNCTION public.commit_match_score(
  p_id text, p_version integer, p_epoch integer, p_actor uuid,
  p_event jsonb, p_correction jsonb, p_scorecard jsonb, p_updated timestamptz
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  m public.matches%ROWTYPE;
  last_seq integer;
  item jsonb;
BEGIN
  SELECT * INTO m FROM public.matches WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR m.version IS DISTINCT FROM p_version
     OR m.scoring_epoch IS DISTINCT FROM p_epoch OR m.active_scorer_id IS DISTINCT FROM p_actor
     OR (m.representative_a_id IS DISTINCT FROM p_actor AND m.representative_b_id IS DISTINCT FROM p_actor)
     OR (p_event IS NULL) = (p_correction IS NULL) THEN RETURN false; END IF;

  IF p_event IS NOT NULL THEN
    IF m.scorecard->>'phase'='completed' OR m.corrections @> jsonb_build_array(
      jsonb_build_object('event',jsonb_build_object('id',p_event->>'id'))) THEN RETURN false; END IF;
  ELSE
    item := m.events->-1;
    IF item IS NULL OR item IS DISTINCT FROM p_correction->'event'
       OR p_correction->>'actorId' IS DISTINCT FROM p_actor::text
       OR (p_correction->>'version')::integer IS DISTINCT FROM p_version+1
       OR m.confirmations <> '[]'::jsonb
       OR (m.first_innings_confirmed AND jsonb_array_length(m.scorecard->'innings')<2)
       OR m.corrections @> jsonb_build_array(jsonb_build_object('id',p_correction->>'id'))
       THEN RETURN false; END IF;
  END IF;

  SELECT coalesce(max(seq),0) INTO last_seq FROM public.match_events WHERE match_id=p_id;
  IF m.scoring_version IS DISTINCT FROM m.version THEN
    -- 0009 may have been backfilled before additional legacy scores or undos.
    FOR item IN SELECT value FROM jsonb_array_elements(m.corrections) LOOP
      UPDATE public.match_events SET revoked_at=(item->>'at')::timestamptz,
        revoked_by=(item->>'actorId')::uuid, correction_id=item->>'id'
        WHERE match_id=p_id AND event_id=item->'event'->>'id' AND revoked_at IS NULL;
    END LOOP;
    INSERT INTO public.match_events(match_id,seq,event_id,command,recorded_at)
      SELECT p_id,last_seq+row_number() OVER (ORDER BY n),e->>'id',e-'id'-'at',(e->>'at')::timestamptz
      FROM jsonb_array_elements(m.events) WITH ORDINALITY AS entries(e,n)
      WHERE NOT EXISTS (SELECT FROM public.match_events WHERE match_id=p_id AND event_id=e->>'id');
    IF (SELECT coalesce(jsonb_agg(event_id ORDER BY seq),'[]'::jsonb)
        FROM public.match_events WHERE match_id=p_id AND revoked_at IS NULL)
       IS DISTINCT FROM jsonb_path_query_array(m.events,'$[*].id') THEN
      RAISE EXCEPTION 'Match history reconciliation failed';
    END IF;
    SELECT coalesce(max(seq),0) INTO last_seq FROM public.match_events WHERE match_id=p_id;
  END IF;

  IF p_event IS NOT NULL THEN
    INSERT INTO public.match_events(match_id,seq,event_id,command,actor_id,recorded_at)
      VALUES(p_id,last_seq+1,p_event->>'id',p_event-'id'-'at',p_actor,(p_event->>'at')::timestamptz);
    m.events := m.events || jsonb_build_array(p_event);
  ELSE
    item := m.events->-1;
    UPDATE public.match_events SET revoked_at=p_updated, revoked_by=p_actor, correction_id=p_correction->>'id'
      WHERE match_id=p_id AND event_id=item->>'id' AND revoked_at IS NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Missing scoring event'; END IF;
    m.events := m.events - (-1);
    m.corrections := m.corrections || jsonb_build_array(p_correction);
  END IF;
  UPDATE public.matches SET events=m.events, corrections=m.corrections, scorecard=p_scorecard,
    updated_at=p_updated, version=p_version+1, scoring_version=p_version+1 WHERE id=p_id;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.commit_match_score(text,integer,integer,uuid,jsonb,jsonb,jsonb,timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.commit_match_score(text,integer,integer,uuid,jsonb,jsonb,jsonb,timestamptz)
  TO service_role;
