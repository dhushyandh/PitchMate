-- Preserve registration CAS and service-only grants while extending the two new draws.
create or replace function public.create_live_tournament(p_meta jsonb,p_slots jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
 declare inserted uuid;
 begin
  if not (jsonb_array_length(p_slots)=0 and coalesce(p_meta->'tournament'->>'phase','')='registration') and jsonb_array_length(p_slots) not between 1 and (case p_meta->'tournament'->>'format' when 'group-knockout' then 256 when 'double-round-robin' then 132 else 124 end) then raise exception 'Invalid fixtures'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_meta->>'owner_id', 891));
  if exists(select 1 from public.live_tournaments where owner_id=(p_meta->>'owner_id')::uuid and source_id=p_meta->>'source_id') then return false; end if;
  if (select count(*) from public.live_tournaments where owner_id=(p_meta->>'owner_id')::uuid)>=100 then raise exception 'Live tournament limit reached' using errcode='P0001'; end if;
  insert into public.live_tournaments(id,owner_id,source_id,tournament,published)
    values((p_meta->>'id')::uuid,(p_meta->>'owner_id')::uuid,p_meta->>'source_id',p_meta->'tournament',(p_meta->>'published')::boolean)
    on conflict(owner_id,source_id) do nothing returning id into inserted;
  if inserted is null then return false; end if;
  insert into public.live_tournament_fixtures(tournament_id,fixture_key,match,summary)
    select inserted,x->>'key',nullif(x->'match','null'::jsonb),nullif(x->'summary','null'::jsonb) from jsonb_array_elements(p_slots) x;
  return true;
 end;
$$;
revoke all on function public.create_live_tournament(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.create_live_tournament(jsonb,jsonb) to service_role;

-- Install the entire bracket and freeze entries in one compare-and-swap transaction.
create or replace function public.schedule_tournament(p_id uuid,p_revision bigint,p_tournament jsonb,p_keys jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if jsonb_array_length(p_keys) not between 1 and (case p_tournament->>'format' when 'group-knockout' then 256 when 'double-round-robin' then 132 else 124 end) or p_tournament->>'phase' is distinct from 'scheduled' then return false; end if;
 update public.live_tournaments set tournament=p_tournament,revision=revision+1
 where id=p_id and revision=p_revision and tournament->>'phase'='registration';
 if not found then return false; end if;
 insert into public.live_tournament_fixtures(tournament_id,fixture_key)
 select p_id,k from jsonb_array_elements_text(p_keys) k;
 return true;
end;
$$;
revoke all on function public.schedule_tournament(uuid,bigint,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.schedule_tournament(uuid,bigint,jsonb,jsonb) to service_role;
