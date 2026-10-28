-- V4.1: Google Sheet destination is shared by all laptops, changed only via the
-- authenticated manager-only Edge Function after a non-writing preview.
-- Run AFTER 001_cloud_gateway.sql and 002_login_and_versioned_backups.sql.
-- Seed specifically with Taekwondo UIT's existing Google Sheet and HKI tab.
-- This script NEVER edits or deletes any Google Sheet or Face ID data.
create table if not exists public.tk_sheet_settings (
  id integer primary key check (id=1),
  spreadsheet_id text not null check (length(spreadsheet_id) between 20 and 150),
  tab_name text not null check (length(tab_name) between 1 and 90),
  version bigint not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.tk_sheet_settings(id,spreadsheet_id,tab_name,version)
values (1,'REPLACE_WITH_YOUR_SHEET_ID','HKI',1)
on conflict (id) do nothing;

create table if not exists public.tk_sheet_settings_history (
  id bigint generated always as identity primary key,
  old_spreadsheet_id text not null,
  old_tab text not null,
  new_spreadsheet_id text not null,
  new_tab text not null,
  old_version bigint not null,
  new_version bigint not null,
  changed_by uuid,
  changed_at timestamptz not null default now()
);

alter table public.tk_sheet_settings enable row level security;
alter table public.tk_sheet_settings_history enable row level security;
revoke all on public.tk_sheet_settings,public.tk_sheet_settings_history from public,anon,authenticated;
grant all on public.tk_sheet_settings,public.tk_sheet_settings_history to service_role;

-- Atomic compare-and-swap with audit history. Only service_role may execute.
create or replace function public.tk_sheet_settings_compare_swap(
    p_expected bigint, p_spreadsheet_id text, p_tab text, p_actor uuid)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $$
declare old_row public.tk_sheet_settings%rowtype;
declare new_version bigint;
begin
  if p_expected is null or p_expected < 1
    or p_spreadsheet_id is null or p_spreadsheet_id !~ '^[A-Za-z0-9_-]{20,150}$'
    or p_tab is null or length(trim(p_tab)) < 1 or length(p_tab) > 90 then
    raise exception 'INVALID_SHEET_CONFIG';
  end if;

  select * into old_row from public.tk_sheet_settings where id=1 for update;
  if not found or old_row.version <> p_expected then
    raise exception 'SHEET_VERSION_CONFLICT';
  end if;
  if old_row.spreadsheet_id=p_spreadsheet_id and old_row.tab_name=p_tab then
    return jsonb_build_object('version',old_row.version,'unchanged',true);
  end if;
  new_version := old_row.version+1;
  update public.tk_sheet_settings
     set spreadsheet_id=p_spreadsheet_id,tab_name=p_tab,version=new_version,
         updated_at=now(),updated_by=p_actor
   where id=1;
  insert into public.tk_sheet_settings_history
    (old_spreadsheet_id,old_tab,new_spreadsheet_id,new_tab,old_version,new_version,changed_by)
  values(old_row.spreadsheet_id,old_row.tab_name,p_spreadsheet_id,p_tab,
         old_row.version,new_version,p_actor);
  return jsonb_build_object('version',new_version,'unchanged',false);
end $$;
revoke all on function public.tk_sheet_settings_compare_swap(bigint,text,text,uuid) from public,anon,authenticated;
grant execute on function public.tk_sheet_settings_compare_swap(bigint,text,text,uuid) to service_role;
