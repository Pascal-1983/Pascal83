-- PASCAL 83 production schema for Supabase PostgreSQL
create extension if not exists pgcrypto;

create type public.user_role as enum ('member','leader','admin','super_admin');
create type public.account_state as enum ('active','inactive');
create type public.assignment_state as enum ('assigned','unassigned');

create table public.user_accounts (
 id uuid primary key default gen_random_uuid(), auth_user_id uuid unique references auth.users(id) on delete set null,
 mobile_number text not null unique check (mobile_number ~ '^\+[1-9][0-9]{7,14}$'), role user_role not null,
 account_status account_state not null default 'active', display_name text, last_login_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.groups (
 id uuid primary key default gen_random_uuid(), group_number text not null unique, group_name text,
 sort_order integer not null default 0, status account_state not null default 'active', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.leaders (
 id uuid primary key default gen_random_uuid(), leader_name text not null, mobile_number text not null unique,
 account_id uuid unique references public.user_accounts(id) on delete set null, account_status account_state not null default 'active',
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.members (
 id uuid primary key default gen_random_uuid(), excel_id text not null unique, member_name text not null, mobile_number text not null,
 group_id uuid references public.groups(id) on delete set null, leader_id uuid references public.leaders(id) on delete set null,
 account_id uuid references public.user_accounts(id) on delete set null, account_status account_state not null default 'active',
 assignment_status assignment_state not null default 'unassigned', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index members_leader_idx on public.members(leader_id); create index members_group_idx on public.members(group_id);
create index members_mobile_idx on public.members(mobile_number); create index members_name_idx on public.members(lower(member_name));
create table public.leader_groups (leader_id uuid references public.leaders(id) on delete cascade,group_id uuid references public.groups(id) on delete cascade,primary key(leader_id,group_id));
create table public.additional_permissions (id uuid primary key default gen_random_uuid(),user_id uuid not null references public.user_accounts(id) on delete cascade,permission_name text not null,granted_by uuid not null references public.user_accounts(id),granted_at timestamptz not null default now(),unique(user_id,permission_name));
create table public.import_history (id uuid primary key default gen_random_uuid(),file_name text not null,imported_by uuid references public.user_accounts(id),imported_at timestamptz not null default now(),mode text not null check(mode in('merge','replace','restore')),records_imported integer default 0,records_updated integer default 0,records_removed integer default 0,import_status text not null,report jsonb not null default '{}'::jsonb);
create table public.data_backups (id uuid primary key default gen_random_uuid(),created_by uuid references public.user_accounts(id),created_at timestamptz not null default now(),reason text not null,snapshot jsonb not null,restored_at timestamptz,restored_by uuid references public.user_accounts(id));
create table public.audit_logs (id bigint generated always as identity primary key,user_id uuid references public.user_accounts(id),action text not null,entity_type text,entity_id text,created_at timestamptz not null default now(),details jsonb not null default '{}'::jsonb);
create table public.login_activity (id bigint generated always as identity primary key,user_id uuid references public.user_accounts(id),event text not null,ip_address inet,user_agent text,created_at timestamptz not null default now());
create table public.app_settings (key text primary key,value jsonb not null,updated_by uuid references public.user_accounts(id),updated_at timestamptz not null default now());
create table public.association_officers (id uuid primary key default gen_random_uuid(),office text not null unique check(office in ('president','secretary','treasurer')),full_name text not null,mobile_number text,updated_by uuid references public.user_accounts(id),updated_at timestamptz not null default now());

create or replace function public.current_account_id() returns uuid language sql stable security definer set search_path=public as $$select id from user_accounts where auth_user_id=auth.uid() and account_status='active' limit 1$$;
create or replace function public.current_role() returns user_role language sql stable security definer set search_path=public as $$select role from user_accounts where auth_user_id=auth.uid() and account_status='active' limit 1$$;
revoke all on function public.current_account_id() from public; grant execute on function public.current_account_id() to authenticated;
revoke all on function public.current_role() from public; grant execute on function public.current_role() to authenticated;

alter table public.user_accounts enable row level security; alter table public.members enable row level security; alter table public.leaders enable row level security; alter table public.groups enable row level security; alter table public.leader_groups enable row level security; alter table public.additional_permissions enable row level security; alter table public.import_history enable row level security; alter table public.data_backups enable row level security; alter table public.audit_logs enable row level security; alter table public.login_activity enable row level security; alter table public.app_settings enable row level security; alter table public.association_officers enable row level security;
create policy accounts_self_or_admin on public.user_accounts for select to authenticated using(id=current_account_id() or public.current_role() in ('admin','super_admin'));
create policy members_read on public.members for select to authenticated using(public.current_role() in ('admin','super_admin') or account_id=current_account_id() or (public.current_role()='leader' and leader_id in(select id from leaders where account_id=current_account_id())));
create policy members_admin_write on public.members for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create or replace function public.is_assigned_leader(p_leader_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.members
    where account_id = public.current_account_id() and leader_id = p_leader_id
  );
$$;
revoke all on function public.is_assigned_leader(uuid) from public;
grant execute on function public.is_assigned_leader(uuid) to authenticated;
create policy leaders_read on public.leaders for select to authenticated using(public.current_role() in ('admin','super_admin') or account_id=public.current_account_id() or public.is_assigned_leader(id));
create policy leaders_admin_write on public.leaders for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create policy groups_read on public.groups for select to authenticated using(public.current_role() in ('admin','super_admin') or id in(select group_id from members where account_id=current_account_id() or leader_id in(select id from leaders where account_id=current_account_id())));
create policy groups_admin_write on public.groups for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create policy super_accounts_write on public.user_accounts for all to authenticated using(public.current_role()='super_admin') with check(public.current_role()='super_admin');
create policy delegated_accounts_insert on public.user_accounts for insert to authenticated with check(public.current_role()='admin' and role in ('member','leader'));
create policy delegated_accounts_update on public.user_accounts for update to authenticated using(public.current_role()='admin' and role in ('member','leader')) with check(public.current_role()='admin' and role in ('member','leader'));
create policy delegated_accounts_delete on public.user_accounts for delete to authenticated using(public.current_role()='admin' and role in ('member','leader'));
create policy admin_leader_groups on public.leader_groups for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create policy super_permissions on public.additional_permissions for all to authenticated using(public.current_role()='super_admin') with check(public.current_role()='super_admin');
create policy delegated_permissions on public.additional_permissions for all to authenticated using(public.current_role()='admin' and exists(select 1 from user_accounts u where u.id=user_id and u.role in ('member','leader'))) with check(public.current_role()='admin' and granted_by=current_account_id() and exists(select 1 from user_accounts u where u.id=user_id and u.role in ('member','leader')));
create policy admin_imports on public.import_history for select to authenticated using(public.current_role()='super_admin');
create policy admin_backups on public.data_backups for select to authenticated using(public.current_role()='super_admin');
create policy admin_audit on public.audit_logs for select to authenticated using(public.current_role() in ('admin','super_admin'));
create policy admin_logins on public.login_activity for select to authenticated using(public.current_role() in ('admin','super_admin'));
create policy admin_settings on public.app_settings for all to authenticated using(public.current_role()='super_admin') with check(public.current_role()='super_admin');
create policy officers_read on public.association_officers for select to authenticated using(true);
create policy officers_super_write on public.association_officers for all to authenticated using(public.current_role()='super_admin') with check(public.current_role()='super_admin');

-- Called only from the server after full validation. A PostgreSQL function is atomic:
-- any failure rolls the entire import back, leaving the prior data intact.
create or replace function public.import_pascal83_data(p_rows jsonb,p_file_name text,p_replace boolean,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r jsonb; gid uuid; lid uuid; aid uuid; removed int:=0; imported int:=0; unique_members int; leader_total int; group_total int;
begin
 if not exists(select 1 from user_accounts where id=p_actor and role='super_admin' and account_status='active') then raise exception 'Super Admin authorization required'; end if;
 if jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>5000 then raise exception 'Invalid import size'; end if;
 if p_replace then
  insert into data_backups(created_by,reason,snapshot) values(p_actor,'Full Excel replacement',jsonb_build_object('members',(select coalesce(jsonb_agg(m),'[]') from members m),'leaders',(select coalesce(jsonb_agg(l),'[]') from leaders l),'groups',(select coalesce(jsonb_agg(g),'[]') from groups g),'leader_groups',(select coalesce(jsonb_agg(lg),'[]') from leader_groups lg)));
  select count(*) into removed from members; delete from members; delete from leader_groups; delete from leaders; delete from groups; delete from user_accounts where role<>'super_admin';
 end if;
 -- Accounts are created only for mobile numbers unique within the member data. Duplicates remain preserved but unlinked for admin review.
 create temporary table import_mobile_counts on commit drop as select x->>'Mobile Number' mobile,count(*) n from jsonb_array_elements(p_rows) x group by 1;
 for r in select * from jsonb_array_elements(p_rows) loop
  insert into groups(group_number,sort_order) values(r->>'Group',case when (r->>'Group')~'^\d+$' then (r->>'Group')::int else 9999 end) on conflict(group_number) do update set updated_at=now() returning id into gid;
  lid:=null;
  if lower(trim(r->>'Leader Name'))<>'not assigned' then
   insert into user_accounts(mobile_number,role,display_name) values(r->>'Leader Mobile Number','leader',r->>'Leader Name') on conflict(mobile_number) do update set display_name=excluded.display_name returning id into aid;
   insert into leaders(leader_name,mobile_number,account_id) values(r->>'Leader Name',r->>'Leader Mobile Number',aid) on conflict(mobile_number) do update set leader_name=excluded.leader_name,account_id=excluded.account_id,updated_at=now() returning id into lid;
   insert into leader_groups(leader_id,group_id) values(lid,gid) on conflict do nothing;
  end if;
  aid:=null;
  if (select n from import_mobile_counts where mobile=r->>'Mobile Number')=1 then insert into user_accounts(mobile_number,role,display_name) values(r->>'Mobile Number','member',r->>'Member Name') on conflict(mobile_number) do update set display_name=excluded.display_name returning id into aid; end if;
  insert into members(excel_id,member_name,mobile_number,group_id,leader_id,account_id,assignment_status) values(r->>'Id',r->>'Member Name',r->>'Mobile Number',gid,lid,aid,case when lid is null then 'unassigned'::assignment_state else 'assigned'::assignment_state end)
  on conflict(excel_id) do update set member_name=excluded.member_name,mobile_number=excluded.mobile_number,group_id=excluded.group_id,leader_id=excluded.leader_id,account_id=excluded.account_id,assignment_status=excluded.assignment_status,updated_at=now();
  imported:=imported+1;
 end loop;
 select count(*) into unique_members from members;select count(*) into leader_total from leaders;select count(*) into group_total from groups;
 insert into import_history(file_name,imported_by,mode,records_imported,records_removed,import_status,report) values(p_file_name,p_actor,case when p_replace then 'replace' else 'merge' end,imported,removed,'completed',jsonb_build_object('members',unique_members,'leaders',leader_total,'groups',group_total));
 insert into audit_logs(user_id,action,entity_type,details) values(p_actor,case when p_replace then 'complete_data_replaced' else 'excel_imported' end,'import',jsonb_build_object('file',p_file_name,'rows',imported,'removed',removed));
 return jsonb_build_object('members',unique_members,'leaders',leader_total,'groups',group_total,'removed',removed);
exception when others then raise;
end$$;
revoke all on function public.import_pascal83_data(jsonb,text,boolean,uuid) from public, anon, authenticated;
grant execute on function public.import_pascal83_data(jsonb,text,boolean,uuid) to service_role;

-- Run once using a service-role SQL session after creating the phone user in Supabase Auth.
create or replace function public.bootstrap_super_admin(p_auth_user uuid,p_phone text,p_name text) returns uuid language plpgsql security definer set search_path=public as $$declare result uuid;begin if exists(select 1 from user_accounts where role='super_admin') then raise exception 'Super Admin already exists';end if;if p_phone !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Invalid E.164 phone number';end if;insert into user_accounts(auth_user_id,mobile_number,role,display_name) values(p_auth_user,p_phone,'super_admin',p_name) returning id into result;return result;end$$;
revoke all on function public.bootstrap_super_admin(uuid,text,text) from public, anon, authenticated;
grant execute on function public.bootstrap_super_admin(uuid,text,text) to service_role;

-- API grants are explicit so automatic access to future tables can stay disabled.
grant usage on schema public to authenticated, service_role;
grant select on public.user_accounts, public.groups, public.leaders, public.members,
  public.import_history, public.audit_logs, public.login_activity, public.association_officers
  to authenticated;
grant select, insert, update, delete on public.user_accounts, public.leaders, public.members,
  public.association_officers to service_role;
grant select (id, group_number) on public.groups to service_role;
grant select, insert on public.audit_logs, public.login_activity to service_role;
grant usage on sequence public.audit_logs_id_seq, public.login_activity_id_seq to service_role;
