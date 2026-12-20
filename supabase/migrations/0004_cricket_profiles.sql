-- Registered player identities and club memberships. API-only, no public table access.
CREATE TABLE public.cricket_profiles (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 display_name text NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 70),
 role text NOT NULL CHECK (role IN ('Batter','Bowler','All-rounder','Wicket-keeper')),
 batting_hand text NOT NULL CHECK (batting_hand IN ('Right-handed','Left-handed','Not set')),
 bowling_style text NOT NULL CHECK (length(bowling_style)<=70),
 location text NOT NULL CHECK (length(location)<=80),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.cricket_teams (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES auth.users(id),
 name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 70),
 code_hash text NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.cricket_members (
 team_id uuid NOT NULL REFERENCES public.cricket_teams(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES public.cricket_profiles(user_id) ON DELETE CASCADE,
 joined_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(team_id,user_id)
);
CREATE INDEX cricket_members_user_idx ON public.cricket_members(user_id);
ALTER TABLE public.cricket_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cricket_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cricket_members ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cricket_profiles,public.cricket_teams,public.cricket_members FROM anon,authenticated;
ALTER TABLE public.matches ADD COLUMN player_links jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(player_links)='array');
CREATE INDEX matches_player_links_idx ON public.matches USING gin(player_links jsonb_path_ops);
-- Atomically create the team and attach its owner as a member.
CREATE FUNCTION public.create_cricket_team(p_id uuid,p_owner uuid,p_name text,p_hash text)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
 INSERT INTO public.cricket_teams(id,owner_id,name,code_hash) VALUES(p_id,p_owner,p_name,p_hash);
 INSERT INTO public.cricket_members(team_id,user_id) VALUES(p_id,p_owner);
 RETURN p_id;
END; $$;
-- Join by hashed invitation, with a serialized capacity check. Repeated joins are idempotent.
CREATE FUNCTION public.join_cricket_team(p_user uuid,p_hash text)
RETURNS uuid LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE t uuid;
BEGIN
 SELECT id INTO t FROM public.cricket_teams WHERE code_hash=p_hash FOR UPDATE;
 IF t IS NULL THEN RETURN NULL; END IF;
 IF EXISTS(SELECT 1 FROM public.cricket_members WHERE team_id=t AND user_id=p_user) THEN RETURN t; END IF;
 IF (SELECT count(*) FROM public.cricket_members WHERE team_id=t)>=30 THEN
  RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Team is full';
 END IF;
 INSERT INTO public.cricket_members(team_id,user_id) VALUES(t,p_user);
 RETURN t;
END; $$;
REVOKE ALL ON FUNCTION public.create_cricket_team(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.join_cricket_team(uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_cricket_team(uuid,uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.join_cricket_team(uuid,text) TO service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.cricket_profiles,public.cricket_teams,public.cricket_members TO service_role;
