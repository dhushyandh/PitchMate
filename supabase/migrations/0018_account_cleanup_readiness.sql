-- Stage first. Existing unmatched IDs require a separate operator review.
-- NOT VALID avoids rewriting historical records while enforcing new writes and deletes.
alter table public.tournament_members
 add constraint pm_member_account foreign key(user_id) references auth.users(id) on delete cascade not valid,
 add constraint pm_member_inviter foreign key(invited_by) references auth.users(id) on delete set null not valid;
alter table public.tournament_followers
 add constraint pm_follower_account foreign key(user_id) references auth.users(id) on delete cascade not valid;
alter table public.tournament_awards alter column confirmed_by drop not null,
 add constraint pm_award_confirmer foreign key(confirmed_by) references auth.users(id) on delete set null not valid;
alter table public.tournament_announcements alter column author_id drop not null,
 add constraint pm_announcement_author foreign key(author_id) references auth.users(id) on delete set null not valid;
alter table public.tournament_activity_logs
 add constraint pm_activity_actor foreign key(actor_id) references auth.users(id) on delete set null not valid;
create index if not exists pm_inviter on public.tournament_members(invited_by);
create index if not exists pm_confirmer on public.tournament_awards(confirmed_by);
create index if not exists pm_author on public.tournament_announcements(author_id);
create index if not exists pm_actor on public.tournament_activity_logs(actor_id);
create index if not exists pm_activity_target on public.tournament_activity_logs((metadata->>'targetUserId'));

create function public.pm_remove_activity_target() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.tournament_activity_logs set metadata=metadata-'targetUserId'
 where metadata->>'targetUserId'=old.id::text;
 return old;
end;
$$;
revoke all on function public.pm_remove_activity_target() from public,anon,authenticated,service_role;
create trigger pm_remove_activity_target before delete on auth.users
for each row execute function public.pm_remove_activity_target();

create or replace function public.pitchmate_ready() returns boolean
language sql stable security invoker set search_path='' as $$
 select to_regclass('public.matches') is not null
 and to_regclass('public.live_fixture_events') is not null
 and to_regclass('public.career_projected_matches') is not null
 and to_regclass('public.account_deletion_requests') is not null
 and to_regprocedure('public.commit_fixture_score(uuid,bigint,text,bigint,uuid,jsonb,text,jsonb,boolean)') is not null
 and (select count(*)=6 from pg_catalog.pg_class c
   where c.relnamespace='public'::regnamespace and c.relrowsecurity
   and c.relname in ('tournament_venues','tournament_members','tournament_followers','tournament_awards','tournament_announcements','tournament_activity_logs')
   and not has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
   and not has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')
   and has_table_privilege('service_role',c.oid,'SELECT')
   and has_table_privilege('service_role',c.oid,'INSERT')
   and has_table_privilege('service_role',c.oid,'UPDATE')
   and has_table_privilege('service_role',c.oid,'DELETE'))
 and (select count(*)=2 from pg_catalog.pg_proc p
   where p.oid in (to_regprocedure('public.create_live_tournament(jsonb,jsonb)'),to_regprocedure('public.schedule_tournament(uuid,bigint,jsonb,jsonb)'))
   and p.prosrc like '%group-knockout%' and p.prosrc like '%256%' and p.prosrc like '%132%'
   and has_function_privilege('service_role',p.oid,'EXECUTE')
   and not has_function_privilege('anon',p.oid,'EXECUTE')
   and not has_function_privilege('authenticated',p.oid,'EXECUTE'))
 and (select count(*)=6 from pg_catalog.pg_constraint where confrelid=(select oid from pg_catalog.pg_class where relnamespace=(select oid from pg_catalog.pg_namespace where nspname='auth') and relname='users')
    and connamespace='public'::regnamespace and conname in ('pm_member_account','pm_member_inviter','pm_follower_account','pm_award_confirmer','pm_announcement_author','pm_activity_actor'))
 and exists(select 1 from pg_catalog.pg_trigger where tgrelid=(select oid from pg_catalog.pg_class where relnamespace=(select oid from pg_catalog.pg_namespace where nspname='auth') and relname='users') and tgname='pm_remove_activity_target' and tgenabled in ('O','A'));
$$;
revoke all on function public.pitchmate_ready() from public,anon,authenticated;
grant execute on function public.pitchmate_ready() to service_role;
