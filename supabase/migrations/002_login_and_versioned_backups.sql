-- V4: authorized Supabase Auth users replace one-time machine-pairing codes.
-- Run 001_cloud_gateway.sql first if V3 schema has not been created.
-- Service-only access. Do not grant table writes to 'authenticated'.

create table if not exists public.tk_app_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('manager','attendance')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.tk_app_users enable row level security;
revoke all on public.tk_app_users from anon, authenticated, public;
grant all on public.tk_app_users to service_role;

-- Encrypted historical copies: a new immutable row for every successful Face ID write.
create table if not exists public.tk_face_history (
  version bigint primary key,
  ciphertext text not null,
  created_at timestamptz not null default now()
);
alter table public.tk_face_history enable row level security;
revoke all on public.tk_face_history from anon, authenticated, public;
grant all on public.tk_face_history to service_role;

-- A single transaction checks revision, updates current state, and archives a copy.
-- Retention: latest 30 versions (about 30 changed Face ID datasets).
create or replace function public.tk_face_compare_swap(p_expected bigint,p_ciphertext text)
returns bigint language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare v_next bigint; v_old text;
begin
  if length(p_ciphertext) > 9000000 then raise exception 'Face ID snapshot too large'; end if;
  select ciphertext into v_old from public.tk_face_state where id=1 for update;
  if v_old is not null and p_expected>0 then
    insert into public.tk_face_history(version,ciphertext)
    values(p_expected,v_old) on conflict(version) do nothing;
  end if;
  update public.tk_face_state
     set version=version+1,ciphertext=p_ciphertext,updated_at=now()
   where id=1 and version=p_expected
   returning version into v_next;
  if v_next is null then raise exception 'VERSION_CONFLICT'; end if;
  insert into public.tk_face_history(version,ciphertext)
  values(v_next,p_ciphertext) on conflict(version) do nothing;
  delete from public.tk_face_history where version in (
    select version from public.tk_face_history order by version desc offset 30
  );
  return v_next;
end $$;
revoke all on function public.tk_face_compare_swap(bigint,text) from public, anon, authenticated;
grant execute on function public.tk_face_compare_swap(bigint,text) to service_role;

-- Once user is added in Supabase Authentication -> Users, authorize using this template
-- (replace the sample email; run as project owner; do not put this in the client):
-- insert into public.tk_app_users(user_id,role,active)
-- select id,'manager',true from auth.users where lower(email)=lower('admin@example.com')
-- on conflict(user_id) do update set role=excluded.role,active=true;
-- For attendance-only: use role 'attendance'. To revoke: set active=false.

-- Critical: migrating existing V3 encrypted face state needs a separately planned
-- transition. New V4 clients deliberately reject legacy ciphertext. Do not run
-- DELETE or reset tk_face_state on a project with valuable V3 data.
