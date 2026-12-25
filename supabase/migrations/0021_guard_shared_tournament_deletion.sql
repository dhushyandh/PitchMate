-- The 0013 cleanup guard checks fixture scorers but predates tournament members.
-- PostgreSQL fires same-kind triggers alphabetically. Run before pitchmate_cleanup_user.
create function public.pm_guard_tournament_members() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Serialize with new membership inserts that take a key-share lock on the parent.
  perform t.id from public.live_tournaments t
    where t.owner_id=old.id order by t.id for update;
  if exists (
    select 1 from public.live_tournaments t
    join public.tournament_members m on m.tournament_id=t.id
    where t.owner_id=old.id and m.user_id<>old.id
  ) then
    raise exception 'Shared tournament ownership requires operator review';
  end if;
  return old;
end;
$$;
revoke all on function public.pm_guard_tournament_members() from public,anon,authenticated,service_role;
create trigger pitchmate_before_member_cleanup before delete on auth.users
for each row execute function public.pm_guard_tournament_members();
