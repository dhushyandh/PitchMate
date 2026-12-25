-- Requires 0018. PostgreSQL rejects unmatched IDs without rewriting user data.
alter table public.tournament_members validate constraint pm_member_account;
alter table public.tournament_members validate constraint pm_member_inviter;
alter table public.tournament_followers validate constraint pm_follower_account;
alter table public.tournament_awards validate constraint pm_award_confirmer;
alter table public.tournament_announcements validate constraint pm_announcement_author;
alter table public.tournament_activity_logs validate constraint pm_activity_actor;
