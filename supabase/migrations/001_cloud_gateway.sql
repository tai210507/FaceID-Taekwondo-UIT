-- Taekwondo UIT Cloud Gateway, run once in Supabase SQL Editor as project owner.
-- All data access through Edge Function (service role); no direct anon/client table access.
create extension if not exists pgcrypto;

create table if not exists public.tk_devices (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  token_hash text unique not null check (length(token_hash) = 64),
  device_role text not null check (device_role in ('manager','attendance')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen timestamptz
);
create table if not exists public.tk_pair_codes (
  code_hash text primary key check (length(code_hash)=64),
  device_role text not null check (device_role in ('manager','attendance')),
  expires_at timestamptz not null,
  redeemed_at timestamptz
);
create table if not exists public.tk_face_state (
  id integer primary key check (id=1),
  version bigint not null default 0,
  ciphertext text,
  updated_at timestamptz not null default now()
);
insert into public.tk_face_state(id) values (1) on conflict do nothing;
create table if not exists public.tk_sheet_lock (
  id integer primary key check(id=1),
  owner uuid,
  locked_until timestamptz
);
insert into public.tk_sheet_lock(id) values(1) on conflict do nothing;

alter table public.tk_devices enable row level security;
alter table public.tk_pair_codes enable row level security;
alter table public.tk_face_state enable row level security;
alter table public.tk_sheet_lock enable row level security;
revoke all on public.tk_devices, public.tk_pair_codes, public.tk_face_state, public.tk_sheet_lock from anon, authenticated, public;
grant all on public.tk_devices, public.tk_pair_codes, public.tk_face_state, public.tk_sheet_lock to service_role;

-- Project owner only: generate one-time code and copy the returned value. Valid 10 minutes.
create or replace function public.tk_create_pair_code(p_role text)
returns text language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare v_code text;
begin
  if p_role not in ('manager','attendance') then raise exception 'Invalid device role'; end if;
  v_code := upper(encode(gen_random_bytes(12),'hex'));
  insert into public.tk_pair_codes(code_hash, device_role, expires_at)
  values (encode(digest(v_code,'sha256'),'hex'),p_role,now()+interval '10 minutes');
  return v_code;
end $$;
revoke all on function public.tk_create_pair_code(text) from public,anon,authenticated;

-- Edge Function claims code in a single transaction. Only service_role can invoke.
create or replace function public.tk_redeem_pair_code(
  p_code_hash text,p_device_name text,p_token_hash text)
returns jsonb language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare v_role text; v_id uuid;
begin
  update public.tk_pair_codes
  set redeemed_at=now()
  where code_hash=p_code_hash and redeemed_at is null and expires_at > now()
  returning device_role into v_role;
  if v_role is null then raise exception 'Code invalid, used or expired'; end if;
  insert into public.tk_devices(name,token_hash,device_role)
  values(left(trim(p_device_name),80),p_token_hash,v_role) returning id into v_id;
  return jsonb_build_object('id',v_id,'role',v_role);
end $$;
revoke all on function public.tk_redeem_pair_code(text,text,text) from public,anon,authenticated;
grant execute on function public.tk_redeem_pair_code(text,text,text) to service_role;

-- CAS: two clients cannot silently overwrite each other's Face ID changes.
create or replace function public.tk_face_compare_swap(p_expected bigint,p_ciphertext text)
returns bigint language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare v_next bigint;
begin
  if length(p_ciphertext) > 9000000 then raise exception 'Face ID snapshot too large'; end if;
  update public.tk_face_state
    set version=version+1, ciphertext=p_ciphertext, updated_at=now()
  where id=1 and version=p_expected
  returning version into v_next;
  if v_next is null then raise exception 'VERSION_CONFLICT'; end if;
  return v_next;
end $$;
revoke all on function public.tk_face_compare_swap(bigint,text) from public,anon,authenticated;
grant execute on function public.tk_face_compare_swap(bigint,text) to service_role;

-- Exclusive lease for Google Sheet changes; released in finally in Edge Function.
create or replace function public.tk_take_sheet_lock(p_owner uuid)
returns boolean language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare got boolean;
begin
 update public.tk_sheet_lock
 set owner=p_owner, locked_until=now()+interval '70 seconds'
 where id=1 and (locked_until is null or locked_until<now() or owner=p_owner)
 returning true into got;
 return coalesce(got,false);
end $$;
revoke all on function public.tk_take_sheet_lock(uuid) from public,anon,authenticated;
grant execute on function public.tk_take_sheet_lock(uuid) to service_role;

create or replace function public.tk_free_sheet_lock(p_owner uuid)
returns void language sql security definer set search_path=public,extensions,pg_temp as $$
 update public.tk_sheet_lock set owner=null,locked_until=null where id=1 and owner=p_owner;
$$;
revoke all on function public.tk_free_sheet_lock(uuid) from public,anon,authenticated;
grant execute on function public.tk_free_sheet_lock(uuid) to service_role;

-- Admin maintenance: revoke a laptop (lookup by id from tk_devices table).
-- update public.tk_devices set active=false where id='DEVICE_UUID';
