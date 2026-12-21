-- Private, unverified local cricket data, separate from verified shared matches.
create table if not exists public.personal_backups (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (length(key) between 3 and 110),
  version bigint not null default 1 check (version between 1 and 2147483647),
  record jsonb not null check (jsonb_typeof(record) = 'object'),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 2200000 and size_bytes = octet_length(record::text)),
  updated_at timestamptz not null default now(),
  primary key(user_id, key)
);
alter table public.personal_backups enable row level security;
revoke all on table public.personal_backups from public, anon, authenticated;
grant select, insert, update, delete on table public.personal_backups to service_role;

-- Serialize revisions and quota checks per account, so concurrent devices
-- cannot silently overwrite each other or exceed the storage allowance.
-- SECURITY INVOKER plus explicit EXECUTE grants restrict this to the backend.
create or replace function public.put_personal_backup(
  p_user_id uuid, p_key text, p_expected_version bigint, p_record jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  prior public.personal_backups%rowtype;
  saved public.personal_backups%rowtype;
  existed boolean;
  item_count bigint;
  total_bytes bigint;
  new_bytes integer := pg_catalog.octet_length(p_record::text);
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_user_id::text, 731));
  select * into prior from public.personal_backups where user_id=p_user_id and key=p_key;
  existed := found;
  if (existed and prior.version <> p_expected_version) or (not existed and p_expected_version <> 0) then
    return null;
  end if;
  select count(*), coalesce(sum(size_bytes),0) into item_count,total_bytes
    from public.personal_backups where user_id=p_user_id;
  if (not existed and item_count >= 2000) or total_bytes-coalesce(prior.size_bytes,0)+new_bytes > 67108864 or new_bytes > 2200000 then
    raise exception 'Personal backup limit reached' using errcode='P0001';
  end if;
  if existed then
    update public.personal_backups set record=p_record, size_bytes=new_bytes, version=prior.version+1, updated_at=pg_catalog.now()
      where user_id=p_user_id and key=p_key and version=p_expected_version returning * into saved;
  else
    insert into public.personal_backups(user_id,key,record,size_bytes)
      values(p_user_id,p_key,p_record,new_bytes) returning * into saved;
  end if;
  return pg_catalog.jsonb_build_object('key',saved.key,'version',saved.version,'record',saved.record,'updated_at',saved.updated_at);
end;
$$;
revoke all on function public.put_personal_backup(uuid,text,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.put_personal_backup(uuid,text,bigint,jsonb) to service_role;
