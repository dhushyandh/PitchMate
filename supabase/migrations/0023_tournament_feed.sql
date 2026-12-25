-- Private inbox. Status changes are produced transactionally by the database.
revoke all on public.tournament_notifications from public,anon,authenticated;
grant select,update(read) on public.tournament_notifications to authenticated;

create function public.pm_registration_inbox() returns trigger language plpgsql
security definer set search_path='' as $$
declare entry jsonb; recipient uuid; label text;
begin
 for entry in select value from jsonb_array_elements(coalesce(new.tournament->'applications','[]')) loop
  if exists(select 1 from jsonb_array_elements(coalesce(old.tournament->'applications','[]')) a
    where a->'team'->>'id'=entry->'team'->>'id' and a->>'status'=entry->>'status'
      and a->>'snapshotVersion' is not distinct from entry->>'snapshotVersion') then continue; end if;
  if entry->>'status' in ('pending','withdrawn') then recipient:=new.owner_id;
  else select id into recipient from auth.users where id::text=entry->>'owner'; end if;
  if recipient is null then continue; end if;
  label:=replace(entry->>'status','-',' ');
  insert into public.tournament_notifications(user_id,dedupe_key,category,title,body,route)
  values(recipient,concat_ws(':',new.id,new.revision,entry->'team'->>'id',label),'registration',
   new.tournament->>'name',concat(entry->'team'->>'name',' · ',label),
   case when recipient=new.owner_id then '/tournaments/manage?id=' else '/tournaments/public?id=' end||new.id)
  on conflict(user_id,dedupe_key) do nothing;
 end loop;
 return new;
end $$;
revoke all on function public.pm_registration_inbox() from public,anon,authenticated;
create trigger pm_registration_changes after update of tournament on public.live_tournaments
 for each row when (old.tournament->'applications' is distinct from new.tournament->'applications')
 execute function public.pm_registration_inbox();

create function public.pm_announcement_inbox() returns trigger language plpgsql
security definer set search_path='' as $$
begin
 if new.visibility='public' then
  insert into public.tournament_notifications(user_id,dedupe_key,category,title,body,route)
  select user_id,'announcement:'||new.id,'announcement',new.title,'New tournament announcement',
   '/tournaments/public?id='||new.tournament_id
  from public.tournament_followers where tournament_id=new.tournament_id and user_id is distinct from new.author_id
  on conflict(user_id,dedupe_key) do nothing;
 end if;
 return new;
end $$;
revoke all on function public.pm_announcement_inbox() from public,anon,authenticated;
create trigger pm_announcement_changes after insert on public.tournament_announcements
 for each row execute function public.pm_announcement_inbox();

-- Select only active fixtures. No registration, invite or player data in the feed.
create index pm_active_fixtures on public.live_tournament_fixtures(tournament_id,fixture_key)
 where summary->>'phase' in ('scoring','innings-break');
create function public.pm_live_feed(search_text text,format_filter text,page_offset integer,page_size integer)
returns table(tid uuid,title text,format text,fixture text,mid text,ground text,overs integer,team_a text,team_b text,score jsonb,started text)
language sql stable security invoker set search_path='' as $$
 select t.id,t.tournament->>'name',t.tournament->>'format',f.fixture_key,
 cfg->>'id',cfg->>'ground',(cfg->>'overs')::integer,cfg#>>'{teams,0,name}',cfg#>>'{teams,1,name}',f.summary,cfg->>'createdAt'
 from public.live_tournament_fixtures f join public.live_tournaments t on t.id=f.tournament_id
 cross join lateral (select f.match->'config' as cfg) c
 where f.summary->>'phase' in ('scoring','innings-break') and t.published and t.tournament->>'listed'='true'
 and coalesce(t.tournament->>'phase','live')<>'cancelled' and t.tournament->>'archived' is distinct from 'true'
 and strpos(lower(concat_ws(' ',t.tournament->>'name',cfg#>>'{teams,0,name}',cfg#>>'{teams,1,name}',f.fixture_key)),lower(search_text))>0
 and case format_filter when '' then true when 'all' then true when 'short' then (cfg->>'overs')::int<=10
 when 'medium' then (cfg->>'overs')::int between 11 and 20 when 'long' then (cfg->>'overs')::int>20
 else t.tournament->>'format'=format_filter end
 order by t.created_at desc,t.id,f.fixture_key limit least(26,page_size+1) offset greatest(0,page_offset)
$$;
revoke all on function public.pm_live_feed(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.pm_live_feed(text,text,integer,integer) to service_role;
