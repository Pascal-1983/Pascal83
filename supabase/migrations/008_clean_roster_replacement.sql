begin;

-- Install the clean roster replacement operation without running it.
create or replace function public.replace_pascal83_roster(p_rows jsonb,p_file_name text,p_actor uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r jsonb; gid uuid; lid uuid; aid uuid; removed int:=0; imported int:=0; unique_members int; leader_total int; group_total int;
begin
 if not exists(select 1 from user_accounts where id=p_actor and role='super_admin' and account_status='active') then raise exception 'Super Admin authorization required'; end if;
 if jsonb_array_length(p_rows)=0 or jsonb_array_length(p_rows)>5000 then raise exception 'Invalid import size'; end if;
 -- Serialize workbook replacements and keep the backup and new roster in one transaction.
 perform pg_advisory_xact_lock(hashtext('pascal83_roster_replacement')::bigint);
 insert into data_backups(created_by,reason,snapshot)
 values (p_actor,'Clean Excel roster replacement',jsonb_build_object(
   'members',(select coalesce(jsonb_agg(m),'[]') from members m),
   'leaders',(select coalesce(jsonb_agg(l),'[]') from leaders l),
   'groups',(select coalesce(jsonb_agg(g),'[]') from groups g),
   'leader_groups',(select coalesce(jsonb_agg(lg),'[]') from leader_groups lg),
   'accounts',(select coalesce(jsonb_agg(to_jsonb(a)-'auth_user_id'-'sign_in_email'),'[]') from user_accounts a where role<>'super_admin'),
   'additional_permissions',(select coalesce(jsonb_agg(p),'[]') from additional_permissions p),
   'association_officers',(select coalesce(jsonb_agg(o),'[]') from association_officers o),
   'app_settings',(select coalesce(jsonb_agg(s),'[]') from app_settings s)
 ));
 select count(*) into removed from members;
 delete from members;
 delete from leader_groups;
 delete from leaders;
 delete from groups;
 delete from additional_permissions;
 delete from association_officers;
 delete from app_settings;
 -- Keep history and backups while removing references to accounts about to be deleted.
 update audit_logs set user_id=null where user_id in (select id from user_accounts where role<>'super_admin');
 update login_activity set user_id=null where user_id in (select id from user_accounts where role<>'super_admin');
 update import_history set imported_by=null where imported_by in (select id from user_accounts where role<>'super_admin');
 update data_backups set created_by=null where created_by in (select id from user_accounts where role<>'super_admin');
 update data_backups set restored_by=null where restored_by in (select id from user_accounts where role<>'super_admin');
 delete from user_accounts where role<>'super_admin';
 -- Accounts are created only for mobile numbers unique within the member data. Duplicates remain preserved but unlinked for admin review.
 create temporary table import_mobile_counts on commit drop as select x->>'Mobile Number' mobile,count(*) n from jsonb_array_elements(p_rows) x group by 1;
 for r in select * from jsonb_array_elements(p_rows) loop
  insert into groups(group_number,sort_order) values(r->>'Group',case when (r->>'Group')~'^\d{1,9}$' then (r->>'Group')::int else 9999 end) on conflict(group_number) do update set updated_at=now() returning id into gid;
  lid:=null;
  if lower(trim(r->>'Leader Name'))<>'not assigned' then
   insert into user_accounts(mobile_number,role,display_name) values(r->>'Leader Mobile Number','leader',r->>'Leader Name') on conflict(mobile_number) do update set
      role = case when user_accounts.role = 'member' then 'leader'::user_role else user_accounts.role end,
      display_name = case when user_accounts.role in ('member', 'leader') then excluded.display_name else user_accounts.display_name end
    returning id into aid;
   insert into leaders(leader_name,mobile_number,account_id) values(r->>'Leader Name',r->>'Leader Mobile Number',aid) on conflict(mobile_number) do update set leader_name=excluded.leader_name,account_id=excluded.account_id,updated_at=now() returning id into lid;
   insert into leader_groups(leader_id,group_id) values(lid,gid) on conflict do nothing;
  end if;
  aid:=null;
  if (select n from import_mobile_counts where mobile=r->>'Mobile Number')=1 then insert into user_accounts(mobile_number,role,display_name) values(r->>'Mobile Number','member',r->>'Member Name') on conflict(mobile_number) do update set
      display_name = case when user_accounts.role = 'member' then excluded.display_name else user_accounts.display_name end
    returning id into aid; end if;
  insert into members(excel_id,member_name,mobile_number,group_id,leader_id,account_id,assignment_status) values(r->>'Id',r->>'Member Name',r->>'Mobile Number',gid,lid,aid,case when lid is null then 'unassigned'::assignment_state else 'assigned'::assignment_state end)
  on conflict(excel_id) do update set member_name=excluded.member_name,mobile_number=excluded.mobile_number,group_id=excluded.group_id,leader_id=excluded.leader_id,account_id=excluded.account_id,assignment_status=excluded.assignment_status,updated_at=now();
  imported:=imported+1;
 end loop;
 select count(*) into unique_members from members;select count(*) into leader_total from leaders;select count(*) into group_total from groups;
 insert into import_history(file_name,imported_by,mode,records_imported,records_removed,import_status,report) values(p_file_name,p_actor,'replace',imported,removed,'completed',jsonb_build_object('members',unique_members,'leaders',leader_total,'groups',group_total));
 insert into audit_logs(user_id,action,entity_type,details) values(p_actor,'complete_data_replaced','import',jsonb_build_object('file',p_file_name,'rows',imported,'removed',removed));
 return jsonb_build_object('members',unique_members,'leaders',leader_total,'groups',group_total,'removed',removed);
end$$;
revoke all on function public.replace_pascal83_roster(jsonb,text,uuid) from public, anon, authenticated;
grant execute on function public.replace_pascal83_roster(jsonb,text,uuid) to service_role;

notify pgrst, 'reload schema';
commit;
