-- Apply this migration to an existing PASCAL 83 database.
alter type public.user_role add value if not exists 'admin' before 'super_admin';

-- Replace the original policies with the four-role hierarchy from schema.sql.
drop policy if exists accounts_self_or_admin on public.user_accounts;
drop policy if exists members_read on public.members;
drop policy if exists members_admin_write on public.members;
drop policy if exists leaders_read on public.leaders;
drop policy if exists leaders_admin_write on public.leaders;
drop policy if exists groups_read on public.groups;
drop policy if exists groups_admin_write on public.groups;
drop policy if exists admin_accounts_write on public.user_accounts;
drop policy if exists admin_leader_groups on public.leader_groups;
drop policy if exists admin_permissions on public.additional_permissions;
drop policy if exists admin_audit on public.audit_logs;
drop policy if exists admin_logins on public.login_activity;

create policy accounts_self_or_admin on public.user_accounts for select to authenticated using(id=public.current_account_id() or public.current_role() in ('admin','super_admin'));
create policy members_read on public.members for select to authenticated using(public.current_role() in ('admin','super_admin') or account_id=public.current_account_id() or (public.current_role()='leader' and leader_id in(select id from public.leaders where account_id=public.current_account_id())));
create policy members_admin_write on public.members for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create policy leaders_read on public.leaders for select to authenticated using(public.current_role() in ('admin','super_admin') or account_id=public.current_account_id() or id in(select leader_id from public.members where account_id=public.current_account_id()));
create policy leaders_admin_write on public.leaders for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create policy groups_read on public.groups for select to authenticated using(public.current_role() in ('admin','super_admin') or id in(select group_id from public.members where account_id=public.current_account_id() or leader_id in(select id from public.leaders where account_id=public.current_account_id())));
create policy groups_admin_write on public.groups for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create policy super_accounts_write on public.user_accounts for all to authenticated using(public.current_role()='super_admin') with check(public.current_role()='super_admin');
create policy delegated_accounts_insert on public.user_accounts for insert to authenticated with check(public.current_role()='admin' and role in ('member','leader'));
create policy delegated_accounts_update on public.user_accounts for update to authenticated using(public.current_role()='admin' and role in ('member','leader')) with check(public.current_role()='admin' and role in ('member','leader'));
create policy delegated_accounts_delete on public.user_accounts for delete to authenticated using(public.current_role()='admin' and role in ('member','leader'));
create policy admin_leader_groups on public.leader_groups for all to authenticated using(public.current_role() in ('admin','super_admin')) with check(public.current_role() in ('admin','super_admin'));
create policy super_permissions on public.additional_permissions for all to authenticated using(public.current_role()='super_admin') with check(public.current_role()='super_admin');
create policy delegated_permissions on public.additional_permissions for all to authenticated using(public.current_role()='admin' and exists(select 1 from public.user_accounts u where u.id=user_id and u.role in ('member','leader'))) with check(public.current_role()='admin' and granted_by=public.current_account_id() and exists(select 1 from public.user_accounts u where u.id=user_id and u.role in ('member','leader')));
create policy admin_audit on public.audit_logs for select to authenticated using(public.current_role() in ('admin','super_admin'));
create policy admin_logins on public.login_activity for select to authenticated using(public.current_role() in ('admin','super_admin'));
