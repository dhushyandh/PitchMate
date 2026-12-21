-- Online copies of local tournaments; client roles have no direct table or RPC access.
create table if not exists public.live_tournaments (
 id uuid primary key,
 owner_id uuid not null references auth.users(id) on delete cascade,
 source_id text not null check(length(source_id) between 1 and 64),
 tournament jsonb not null check(jsonb_typeof(tournament)='object'),
 published boolean not null default false,
 revision bigint not null default 0 check(revision>=0),
 created_at timestamptz not null default now(),
 unique(owner_id,source_id)
);
create table if not exists public.live_tournament_fixtures (
 tournament_id uuid not null references public.live_tournaments(id) on delete cascade,
 fixture_key text not null check(length(fixture_key) between 2 and 30),
 version bigint not null default 0 check(version>=0),
 match jsonb check(match is null or (jsonb_typeof(match)='object' and octet_length(match::text)<=2200000)),
 summary jsonb check(summary is null or jsonb_typeof(summary)='object'),
 scorer_id uuid references auth.users(id) on delete set null,
 invite_hash text check(invite_hash is null or length(invite_hash)=64),
 invite_expires timestamptz,
 primary key(tournament_id,fixture_key),
 check((match is null)=(summary is null))
);
create index if not exists live_tournaments_owner_idx on public.live_tournaments(owner_id,created_at desc);
create index if not exists live_tournament_fixtures_scorer_idx on public.live_tournament_fixtures(scorer_id,tournament_id) where scorer_id is not null;
alter table public.live_tournaments enable row level security;
alter table public.live_tournament_fixtures enable row level security;
revoke all on public.live_tournaments, public.live_tournament_fixtures from public,anon,authenticated;
grant select,insert,update,delete on public.live_tournaments,public.live_tournament_fixtures to service_role;

-- Atomic snapshot of fixture metadata and compact scores, no histories.
create or replace function public.read_live_tournament(p_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('meta',jsonb_build_object('id',t.id,'owner_id',t.owner_id,'source_id',t.source_id,'tournament',t.tournament,'published',t.published,'revision',t.revision),
 'slots',coalesce((select jsonb_agg(jsonb_build_object('key',f.fixture_key,'version',f.version,'config',f.match->'config','summary',f.summary,'scorer_id',f.scorer_id,'invite_hash',f.invite_hash,'invite_expires',f.invite_expires) order by f.fixture_key)
 from public.live_tournament_fixtures f where f.tournament_id=t.id),'[]'::jsonb))
 from public.live_tournaments t where t.id=p_id;
$$;

-- Bounded account discovery, including fixtures assigned to an external scorer.
create or replace function public.list_live_tournaments(p_user uuid,p_offset integer) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'sourceId',q.source_id,'name',q.tournament->>'name','format',q.tournament->>'format','squadCount',jsonb_array_length(q.tournament->'teams'),'public',q.published,'role',case when q.owner_id=p_user then 'owner' else 'scorer' end) order by q.created_at desc,q.id),'[]'::jsonb)
 from (select t.* from public.live_tournaments t where t.owner_id=p_user or exists(select 1 from public.live_tournament_fixtures f where f.tournament_id=t.id and f.scorer_id=p_user) order by t.created_at desc,t.id limit 50 offset greatest(p_offset,0)) q;
$$;

-- A publish is all-or-nothing. Repeated publication from the same local source never overwrites live scores.
create or replace function public.create_live_tournament(p_meta jsonb,p_slots jsonb) returns boolean
language plpgsql security invoker set search_path='' as $$
 declare inserted uuid;
 begin
  if jsonb_array_length(p_slots) not between 1 and 121 then raise exception 'Invalid fixtures'; end if;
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

-- Briefly lock the tournament row for structural changes and fixture CAS. Normal balls
-- only increment their own fixture version; unrelated matches can score in parallel.
-- A qualifying completion, correction, new fixture or result edit bumps the structure
-- revision so an outdated bracket cannot be started.
create or replace function public.change_live_tournament(
 p_id uuid,p_revision bigint,p_key text,p_version bigint,p_slot jsonb,p_tournament jsonb,p_published boolean,p_bump boolean
) returns boolean language plpgsql security invoker set search_path='' as $$
 declare prior bigint; saved bigint;
 begin
  select revision into prior from public.live_tournaments where id=p_id for update;
  if not found or prior<>p_revision then return false; end if;
  if p_key is not null then
   update public.live_tournament_fixtures set
     version=version+1,
     match=nullif(p_slot->'match','null'::jsonb),
     summary=nullif(p_slot->'summary','null'::jsonb),
     scorer_id=(p_slot->>'scorer_id')::uuid,
     invite_hash=p_slot->>'invite_hash',
     invite_expires=(p_slot->>'invite_expires')::timestamptz
   where tournament_id=p_id and fixture_key=p_key and version=p_version returning version into saved;
   if saved is null then return false; end if;
  end if;
  if p_bump then
   update public.live_tournaments set revision=revision+1,tournament=coalesce(p_tournament,tournament),published=coalesce(p_published,published) where id=p_id;
  end if;
  return true;
 end;
$$;
revoke all on function public.read_live_tournament(uuid),public.list_live_tournaments(uuid,integer),public.create_live_tournament(jsonb,jsonb),public.change_live_tournament(uuid,bigint,text,bigint,jsonb,jsonb,boolean,boolean) from public,anon,authenticated;
grant execute on function public.read_live_tournament(uuid),public.list_live_tournaments(uuid,integer),public.create_live_tournament(jsonb,jsonb),public.change_live_tournament(uuid,bigint,text,bigint,jsonb,jsonb,boolean,boolean) to service_role;
