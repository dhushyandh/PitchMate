-- Owner opt-in. No changes to scoring rows, invitations or existing match visibility.
create table public.pm_live_listings (
 match_id text primary key references public.matches(id) on delete cascade,
 owner_id uuid not null references auth.users(id) on delete cascade,
 listed_at timestamptz not null default now()
);
alter table public.pm_live_listings enable row level security;
revoke all on public.pm_live_listings from public,anon,authenticated;
create index pm_listing_owner on public.pm_live_listings(owner_id);
create index pm_listing_order on public.pm_live_listings(listed_at desc,match_id);

create function public.pm_listing(mid text, enabled boolean default null) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.matches where id=mid and owner_id=auth.uid();
 if not found then
  if enabled is null then return null; end if;
  raise exception 'Only the match owner can list this match';
 end if;
 if enabled then
  if exists(select 1 from public.matches where id=mid and scorecard->>'phase'='completed') then raise exception 'Match ended'; end if;
  insert into public.pm_live_listings(match_id,owner_id) values(mid,auth.uid()) on conflict do nothing;
 elsif enabled=false then
  delete from public.pm_live_listings where match_id=mid;
 end if;
 return exists(select 1 from public.pm_live_listings where match_id=mid and owner_id=auth.uid());
end $$;

create function public.pm_shared_live(mid text default null,skip_rows integer default 0)
returns setof jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('matchId',m.id,'source','shared','version',m.version,'verified',false,
 'overs',m.config->'overs','ground',coalesce(m.config->>'ground',''),'updatedAt',m.updated_at,
 'teams',(select jsonb_agg(jsonb_build_object('name',team->>'name','players',
 case when mid is not null then team->'players' else '[]'::jsonb end) order by pos)
 from jsonb_array_elements(m.config->'teams') with ordinality as x(team,pos)),
 'scorecard',case when mid is not null then m.scorecard else jsonb_build_object('phase',m.scorecard->'phase',
 'innings',(select jsonb_agg(jsonb_build_object('batting',inn->'batting','runs',inn->'runs',
 'wickets',inn->'wickets','balls',inn->'balls') order by pos)
 from jsonb_array_elements(m.scorecard->'innings') with ordinality as i(inn,pos))) end)
 from public.pm_live_listings l join public.matches m on m.id=l.match_id and m.owner_id=l.owner_id
 where auth.uid() is not null and (mid is null or m.id=mid)
 and m.scorecard->>'phase' in ('scoring','innings-break')
 order by l.listed_at desc,l.match_id limit 21 offset greatest(0,skip_rows)
$$;

create function public.pm_my_history(before_date timestamptz default null,before_id text default null)
returns setof jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('matchId',p.match_id,'team',p.team_name,'opponent',p.opponent_name,
 'date',p.played_at,'result',p.result,'runs',p.runs,'balls',p.balls,'fours',p.fours,'sixes',p.sixes,
 'wickets',p.wickets,'bowledBalls',p.bowled_balls,'conceded',p.conceded,'batted',p.batted,'bowled',p.bowled,
 'notOut',p.batted and exists(
  select 1 from public.matches m cross join lateral jsonb_array_elements(m.player_links) link
  cross join lateral jsonb_array_elements(m.scorecard->'innings') inn
  cross join lateral jsonb_array_elements(inn->'batters') bat
  where m.id=p.match_id and link->>'userId'=p.user_id::text and inn->>'batting'=link->>'side'
   and lower(btrim(bat->>'name'))=lower(btrim(link->>'scoreName')) and nullif(bat->>'dismissal','') is null
 ))
 from public.player_match_performances p where p.user_id=auth.uid()
 and (before_date is null or p.played_at<before_date or (p.played_at=before_date and p.match_id>before_id))
 order by p.played_at desc,p.match_id limit 100
$$;
revoke all on function public.pm_listing(text,boolean),public.pm_shared_live(text,integer),public.pm_my_history(timestamptz,text) from public,anon;
grant execute on function public.pm_listing(text,boolean),public.pm_shared_live(text,integer),public.pm_my_history(timestamptz,text) to authenticated;

-- Emit once per change, never on delivery-by-delivery score updates.
create function public.pm_event_inbox() returns trigger
language plpgsql security definer set search_path='' as $$
declare tid uuid; recipient uuid; kind text; msg text; event_key text; cup text;
begin
 if tg_table_name='live_tournaments' then
  tid:=new.id;
  if old.tournament->'excluded' is distinct from new.tournament->'excluded' then
   kind:='discipline'; msg:='Team eligibility changed. Check the updated standings.';
  elsif old.tournament->'edits' is distinct from new.tournament->'edits'
    or old.tournament->'teams' is distinct from new.tournament->'teams'
    or old.tournament->'phase' is distinct from new.tournament->'phase' then
   kind:='fixture'; msg:='Tournament updated. Review the latest fixtures and status.';
  else return new; end if;
  event_key:=new.revision::text;
 elsif tg_table_name='tournament_awards' then
  tid:=new.tournament_id; kind:='award'; msg:='Award confirmed · '||new.player_name;
  event_key:=new.id::text||':'||new.confirmed_at::text;
 elsif tg_table_name='tournament_members' then
  tid:=new.tournament_id; recipient:=new.user_id; kind:='team'; msg:='Your tournament role · '||new.role;
  event_key:=new.id::text||':'||new.role||':'||new.updated_at::text;
 else
  tid:=new.tournament_id; recipient:=new.scorer_id; kind:='scoring';
  if recipient is null then return new; end if;
  msg:='Scorer access granted · '||new.fixture_key;
  event_key:=new.fixture_key||':'||new.version::text;
 end if;
 select tournament->>'name' into cup from public.live_tournaments where id=tid and published;
 if cup is null then return new; end if;
 insert into public.tournament_notifications(user_id,dedupe_key,category,title,body,route)
 select u,concat_ws(':',kind,tid,event_key),kind,cup,msg,
  case when kind='scoring' then '/tournaments/online?id=' else '/tournaments/public?id=' end||tid
 from (select recipient as u where recipient is not null union all
       select user_id from public.tournament_followers where recipient is null and tournament_id=tid) recipients
 on conflict(user_id,dedupe_key) do nothing;
 return new;
end $$;
revoke all on function public.pm_event_inbox() from public,anon,authenticated;
create trigger pm_fixture_inbox after update of tournament on public.live_tournaments
 for each row execute function public.pm_event_inbox();
create trigger pm_scorer_inbox after update of scorer_id on public.live_tournament_fixtures
 for each row when (old.scorer_id is distinct from new.scorer_id) execute function public.pm_event_inbox();
create trigger pm_role_inbox after insert or update of role on public.tournament_members
 for each row execute function public.pm_event_inbox();
create trigger pm_award_inbox after insert or update on public.tournament_awards
 for each row execute function public.pm_event_inbox();
