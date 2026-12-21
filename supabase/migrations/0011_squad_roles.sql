-- Team roles refer only to current members. Leaving clears the role, not the team.
ALTER TABLE public.cricket_teams
  ADD COLUMN captain_id uuid,
  ADD COLUMN keeper_id uuid,
  ADD CONSTRAINT captain_in_squad FOREIGN KEY(id,captain_id)
    REFERENCES public.cricket_members(team_id,user_id) ON DELETE SET NULL (captain_id),
  ADD CONSTRAINT keeper_in_squad FOREIGN KEY(id,keeper_id)
    REFERENCES public.cricket_members(team_id,user_id) ON DELETE SET NULL (keeper_id);
