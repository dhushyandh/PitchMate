-- 120 round-robin games plus four playoff fixtures. Preserve the existing RPC permissions.
create or replace function public.create_live_tournament(p_meta jsonb,p_slots jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
 declare inserted uuid;
 begin
  if jsonb_array_length(p_slots) not between 1 and 124 then raise exception 'Invalid fixtures'; end if;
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
