-- Broadcast only a match ID topic and version. Credentials and scorecard rows
-- are never broadcast. Representatives fetch the authorized snapshot via API.
CREATE OR REPLACE FUNCTION public.can_receive_match_topic(topic text)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.matches m
   WHERE ('match:' || m.id) = topic AND
   (m.representative_a_id = auth.uid() OR m.representative_b_id = auth.uid())
 );
$$;
REVOKE ALL ON FUNCTION public.can_receive_match_topic(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_receive_match_topic(text) TO authenticated;
CREATE POLICY pitchmate_match_broadcast_read ON realtime.messages
FOR SELECT TO authenticated
USING (public.can_receive_match_topic(realtime.topic()));
CREATE OR REPLACE FUNCTION public.broadcast_match_version()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.version IS DISTINCT FROM OLD.version THEN
    BEGIN
      PERFORM realtime.send(jsonb_build_object('version', NEW.version), 'changed', 'match:' || NEW.id, true);
    EXCEPTION WHEN OTHERS THEN
      -- The API polling fallback still works if Realtime is unavailable.
      RAISE WARNING 'Pitchmate broadcast failed for match version %', NEW.version;
    END;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.broadcast_match_version() FROM PUBLIC;
CREATE TRIGGER pitchmate_match_version_update
AFTER UPDATE ON public.matches
FOR EACH ROW EXECUTE FUNCTION public.broadcast_match_version();
